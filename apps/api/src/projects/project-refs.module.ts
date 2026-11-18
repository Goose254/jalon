// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { ProjectsModule } from './projects.module.js'

/** Rend la résolution des références de projet (identifiant, clé, clé de ticket) disponible au garde de permission. */
@Global()
@Module({ imports: [ProjectsModule], exports: [ProjectsModule] })
export class ProjectRefsModule {}
