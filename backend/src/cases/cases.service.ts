import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CaseFile, Difficulty } from './case.entity.js';
import { SEED_CASES } from './cases.seed.js';

@Injectable()
export class CasesService implements OnModuleInit {
  constructor(
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
  ) {}

  async onModuleInit() {
    for (const seed of SEED_CASES) {
      const exists = await this.cases.existsBy({ slug: seed.slug });
      if (!exists) await this.cases.save(this.cases.create(seed));
    }
  }

  findAll(difficulty?: Difficulty): Promise<CaseFile[]> {
    return this.cases.find({
      where: difficulty ? { difficulty } : {},
      order: { estimatedMinutes: 'ASC' },
    });
  }

  async findOne(id: string): Promise<CaseFile> {
    const found = await this.cases.findOneBy({ id });
    if (!found) throw new NotFoundException('Enquête introuvable');
    return found;
  }
}
