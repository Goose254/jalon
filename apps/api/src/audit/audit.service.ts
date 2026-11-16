// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AuditRepo } from './audit.repo.js'
import type { AuditEntry } from './audit.types.js'

@Injectable()
export class AuditService {
  constructor(private readonly repo: AuditRepo) {}

  /** Écrit un événement. Une erreur remonte : l'appelant décide si l'action peut se poursuivre sans trace. */
  record(entry: AuditEntry): Promise<void> {
    return this.repo.insert(entry)
  }
}
