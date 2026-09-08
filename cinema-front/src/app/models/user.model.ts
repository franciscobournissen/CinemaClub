export interface User {
  id: number;
  name: string;
  email: string;
  // El backend expone password en /api/users; nunca se muestra en el front.
  password?: string;
}
