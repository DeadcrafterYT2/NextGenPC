import { ok, warn, fail, pending } from '../types.js';
import { combine } from './_shared.js';

const RECOMMENDED_HEADROOM_FACTOR = 1.3;

/** PSU: recommended wattage with reserve, efficiency rating, GPU power connectors. */
export function checkPsu(candidate, build) {
  const results = [];

  const powerHungryComponents = [build.cpu, build.gpu].filter(Boolean);
  if (powerHungryComponents.length === 0) {
    results.push(pending(['CPU/GPU noch nicht gewählt - benötigte Wattzahl kann nicht ermittelt werden.']));
  } else {
    const totalDraw = powerHungryComponents.reduce((sum, c) => sum + (c.specs.tdpWatts ?? 0), 0);
    const recommendedWithHeadroom = Math.ceil(totalDraw * RECOMMENDED_HEADROOM_FACTOR);
    if (candidate.specs.wattage < totalDraw) {
      results.push(fail([`Netzteil-Leistung ${candidate.specs.wattage}W reicht nicht für geschätzten Verbrauch von ${totalDraw}W.`]));
    } else if (candidate.specs.wattage < recommendedWithHeadroom) {
      results.push(
        warn([
          `Netzteil bietet wenig Reserve (${candidate.specs.wattage}W bei ${totalDraw}W Verbrauch) - empfohlen sind mind. ${recommendedWithHeadroom}W.`,
        ]),
      );
    } else {
      results.push(ok());
    }
  }

  if (!candidate.specs.efficiencyRating) {
    results.push(warn(['Keine Effizienzklasse (80+ Zertifizierung) hinterlegt.']));
  } else {
    results.push(ok());
  }

  if (!build.gpu) {
    results.push(pending(['GPU noch nicht gewählt - Stromanschlüsse können nicht geprüft werden.']));
  } else {
    const missing = (build.gpu.specs.powerConnectors ?? []).filter((c) => !(candidate.specs.connectors ?? []).includes(c));
    if (missing.length) {
      results.push(fail([`Netzteil hat nicht die von der GPU benötigten Anschlüsse: ${missing.join(', ')}.`]));
    } else {
      results.push(ok());
    }
  }

  return combine(results);
}
