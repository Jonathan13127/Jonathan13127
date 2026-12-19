import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@enquetes/shared';
import { toPublicUser } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class AdminService {
  constructor(private readonly users: UsersService) {}

  async listUsers(search?: string) {
    return (await this.users.search(search)).map(toPublicUser);
  }

  async setRole(adminId: string, userId: string, role: Role) {
    if (adminId === userId) {
      throw new BadRequestException(
        'Vous ne pouvez pas modifier votre propre rôle',
      );
    }
    const user = await this.users.setRole(userId, role);
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    return toPublicUser(user);
  }

  async deleteUser(adminId: string, userId: string) {
    if (adminId === userId) {
      throw new BadRequestException(
        'Vous ne pouvez pas supprimer votre propre compte',
      );
    }
    if (!(await this.users.remove(userId))) {
      throw new NotFoundException('Utilisateur introuvable');
    }
  }
}
