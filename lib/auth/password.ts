export const recoveryConfirmation = "Si el correo está asociado a una cuenta activa en la empresa seleccionada, recibirás un enlace para restablecer tu contraseña. Revisa también la carpeta de correo no deseado."

export function passwordError(password: string, confirmation: string) {
  if ([...password].length < 8 || [...password].length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Usa entre 8 y 72 caracteres, con al menos una letra y un número."
  if (password !== confirmation) return "Las contraseñas no coinciden."
  return null
}
