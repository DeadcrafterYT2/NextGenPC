export const Role = Object.freeze({
  CUSTOMER: 'customer',
  EMPLOYEE: 'employee',
  ADMIN: 'admin',
});

export function isInternalRole(role) {
  return role === Role.EMPLOYEE || role === Role.ADMIN;
}

export function isAdmin(role) {
  return role === Role.ADMIN;
}
