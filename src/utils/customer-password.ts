export const customerPasswordRules = {
  required: "La contraseña es obligatoria",
  minLength: { value: 8, message: "Debe tener al menos 8 caracteres" },
  validate: (value: string) => {
    if (!/[A-Z]/.test(value)) return "Debe contener al menos una mayúscula";
    if (!/[a-z]/.test(value)) return "Debe contener al menos una minúscula";
    if (!/[0-9]/.test(value)) return "Debe contener al menos un número";
    if (/\s/.test(value)) return "No puede contener espacios";
    return true;
  },
};
