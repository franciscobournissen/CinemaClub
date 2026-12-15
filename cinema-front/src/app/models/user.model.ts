import { Role } from './auth.model';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}
