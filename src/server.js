import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  Role,
  isInternalRole,
  DigitecProvider,
  BrackProvider,
  AmazonProvider,
  AlternateProvider,
  MicrospotProvider,
  StegProvider,
  ManualSupplierProvider,
  SupplierRegistry,
  AvailabilityService,
  CompatibilityEngine,
  CompatibilityStatus,
  MarkupEngine,
  PricingService,
  SupplierUnavailableError,
} from './index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');

const CATEGORIES = ['cpu', 'mainboard', 'gpu', 'ram', 'psu', 'case', 'cooler', 'ssd'];
const COMPLEXITY_TIERS = ['simple', 'standard', 'gaming', 'creator', 'workstation', 'high_end', 'special_order'];

// Default supplier priority: Digitec -> Brack -> Amazon -> Alternate -> Microspot -> Steg -> manual fallback.
// Digitec/Brack/Amazon have no credentials configured in this environment, so every request to them
// fails fast (SupplierUnavailableError) and falls through - this is the exact "Digitec not technically
// integrable" scenario the business asked the registry to handle transparently.
const registry = new SupplierRegistry([
  new DigitecProvider(),
  new BrackProvider(),
  new AmazonProvider(),
  new AlternateProvider(),
  new MicrospotProvider(),
  new StegProvider(),
  new ManualSupplierProvider(),
]);

const availabilityService = new AvailabilityService();
const compatibilityEngine = new CompatibilityEngine();
const markupEngine = await MarkupEngine.loadDefault();
const pricingService = new PricingService(markupEngine);

function roleFromRequest(req) {
  const header = (req.headers['x-role'] || '').toLowerCase();
  return Object.values(Role).includes(header) ? header : Role.CUSTOMER;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf-8'));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function resolveProduct(productId) {
  return registry.getProduct(productId);
}

/** Resolves every selected id in a submitted build into full product objects. */
async function buildFromIds(ids = {}) {
  const build = {};
  for (const category of CATEGORIES) {
    if (category === 'ssd') {
      const ssdIds = ids.ssd ?? [];
      build.ssd = await Promise.all(ssdIds.map((id) => resolveProduct(id)));
    } else if (ids[category]) {
      build[category] = await resolveProduct(ids[category]);
    }
  }
  if (ids.intendedUseCase) build.intendedUseCase = ids.intendedUseCase;
  return build;
}

function toPartSummary(product, role) {
  const customerPrice = round2(product.purchasePrice * (1 + markupEngine.getRules().basePercent / 100));
  const summary = {
    id: product.productId,
    name: product.name,
    category: product.category,
    specs: product.specs,
    price: customerPrice,
  };
  if (isInternalRole(role)) {
    summary.purchasePrice = product.purchasePrice;
    summary.supplier = product.resolvedBy ?? product.supplier;
  }
  return summary;
}

/** Customers get a neutral note, staff get the concrete rule violations. */
function compatibilityNoteForRole(overall, role) {
  if (!isInternalRole(role)) {
    if (overall.overallStatus === CompatibilityStatus.INCOMPATIBLE) {
      return 'Diese Konfiguration ist nicht kompatibel - bitte Auswahl anpassen.';
    }
    if (overall.overallStatus === CompatibilityStatus.COMPATIBLE_WITH_WARNING) {
      return 'Konfiguration möglich, aber bitte Hinweise beachten.';
    }
    return null;
  }
  return Object.entries(overall.perComponent)
    .flatMap(([category, result]) => (Array.isArray(result) ? result : [result]).map((r) => ({ category, ...r })))
    .filter((r) => r.status !== CompatibilityStatus.COMPATIBLE);
}

async function handlePartsList(req, res, url) {
  const category = url.searchParams.get('category');
  if (!category || !CATEGORIES.includes(category)) {
    return sendJson(res, 400, { error: `category must be one of ${CATEGORIES.join(', ')}` });
  }
  const role = roleFromRequest(req);
  const all = await registry.searchProducts('');
  const parts = all.filter((p) => p.category === category).map((p) => toPartSummary(p, role));
  sendJson(res, 200, { category, parts });
}

async function handlePartAvailability(req, res, productId) {
  const role = roleFromRequest(req);
  const raw = await registry.getAvailability(productId);
  sendJson(res, 200, availabilityService.buildView(raw, role));
}

async function handleCompatibility(req, res) {
  const body = await readJsonBody(req);
  if (!body.category || !CATEGORIES.includes(body.category) || !body.candidateId) {
    return sendJson(res, 400, { error: 'category and candidateId are required' });
  }
  const [candidate, build] = await Promise.all([resolveProduct(body.candidateId), buildFromIds(body.build)]);
  const result = compatibilityEngine.evaluateComponent(body.category, candidate, build);
  sendJson(res, 200, result);
}

async function handleQuote(req, res) {
  const role = roleFromRequest(req);
  const body = await readJsonBody(req);
  const build = await buildFromIds(body.build);

  const overall = compatibilityEngine.evaluateBuild(build);
  if (overall.overallStatus === CompatibilityStatus.INCOMPATIBLE) {
    return sendJson(res, 409, {
      error: 'incompatible_build',
      compatibilityNote: compatibilityNoteForRole(overall, role),
    });
  }

  const components = CATEGORIES.flatMap((category) => {
    const value = build[category];
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  });

  const availabilityStatuses = await Promise.all(
    components.map(async (c) => (await registry.getAvailability(c.productId)).status),
  );

  const complexityTier = COMPLEXITY_TIERS.includes(body.build?.intendedUseCase) ? body.build.intendedUseCase : 'standard';

  const pricing = pricingService.calculate({
    purchasePrice: components.reduce((sum, c) => sum + c.purchasePrice, 0),
    markupContext: {
      componentCount: components.length,
      distinctSupplierCount: new Set(components.map((c) => c.resolvedBy)).size,
      availabilityStatuses,
      complexityTier,
      assemblyEffort: body.assemblyEffort,
      urgency: body.urgency,
      priceVolatilityRisk: body.priceVolatilityRisk,
      supportWarrantyEffort: body.supportWarrantyEffort,
    },
    assemblyCost: body.assemblyCost ?? 0,
    serviceCost: body.serviceCost ?? 0,
    optionalExtras: body.optionalExtras ?? [],
  });

  sendJson(res, 200, {
    compatibility: overall.overallStatus,
    compatibilityNote: compatibilityNoteForRole(overall, role),
    pricing: pricingService.buildView(pricing, role),
  });
}

async function serveStaticFile(req, res, pathname) {
  const filePath = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (filePath.includes('..')) return sendJson(res, 400, { error: 'invalid path' });
  try {
    const contents = await readFile(path.join(ROOT_DIR, filePath));
    const ext = path.extname(filePath);
    const contentType = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': `${contentType}; charset=utf-8` });
    res.end(contents);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (req.method === 'GET' && url.pathname === '/api/parts') {
      return await handlePartsList(req, res, url);
    }
    const availabilityMatch = url.pathname.match(/^\/api\/parts\/([^/]+)\/availability$/);
    if (req.method === 'GET' && availabilityMatch) {
      return await handlePartAvailability(req, res, decodeURIComponent(availabilityMatch[1]));
    }
    if (req.method === 'POST' && url.pathname === '/api/compatibility') {
      return await handleCompatibility(req, res);
    }
    if (req.method === 'POST' && url.pathname === '/api/quote') {
      return await handleQuote(req, res);
    }
    if (req.method === 'GET') {
      return await serveStaticFile(req, res, url.pathname);
    }
    sendJson(res, 404, { error: 'not found' });
  } catch (err) {
    if (err instanceof SupplierUnavailableError) {
      return sendJson(res, 404, { error: 'product_not_found' });
    }
    console.error(err);
    sendJson(res, 500, { error: 'internal_error' });
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`NextGenPC server listening on http://localhost:${PORT}`);
});

export { server };
