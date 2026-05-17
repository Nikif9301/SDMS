export function logout() {
  localStorage.removeItem("auth");
  localStorage.removeItem("user_email");
}