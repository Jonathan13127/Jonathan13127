import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AssetStatus, CaseAsset } from '../cases/case-asset.entity.js';
import { CaseStep } from '../cases/case-step.entity.js';
import { CaseFile } from '../cases/case.entity.js';
import { Role } from '../users/role.js';
import { toPublicUser } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly users: UsersService,
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseStep) private readonly steps: Repository<CaseStep>,
    @InjectRepository(CaseAsset) private readonly assets: Repository<CaseAsset>,
  ) {}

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

  /** Active ou désactive une enquête. L'activation exige un contenu jouable. */
  async setCaseEnabled(caseId: string, isEnabled: boolean) {
    const caseFile = await this.cases.findOneBy({ id: caseId });
    if (!caseFile) throw new NotFoundException('Enquête introuvable');

    if (isEnabled) {
      const steps = await this.steps.countBy({ caseFileId: caseId });
      if (steps === 0) {
        throw new BadRequestException(
          'Impossible d’activer une enquête sans étape',
        );
      }
      const pending = await this.assets.countBy({
        caseFileId: caseId,
        status: AssetStatus.Pending,
      });
      if (pending > 0) {
        throw new BadRequestException(
          `${pending} média(s) en cours d'envoi : terminez ou supprimez-les avant d'activer`,
        );
      }
    }
    caseFile.isEnabled = isEnabled;
    await this.cases.save(caseFile);
    return { id: caseFile.id, isEnabled: caseFile.isEnabled };
  }
}
