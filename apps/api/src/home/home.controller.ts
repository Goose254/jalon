// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, NotFoundException, Post, Put } from '@nestjs/common'

// -- Imports internes --
import { homeLayoutBody, recordRecentBody } from './home.schemas.js'
import { HomeService } from './home.service.js'
import type { HomeRecent, HomeView } from './home.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** L'accueil de la personne connectée et ses consultations récentes : tout est limité à ce qu'elle lit. */
@Controller()
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Authenticated()
  @Get('home')
  read(@CurrentPrincipal() principal: Principal): Promise<HomeView> {
    return this.home.read(principal)
  }

  /** La disposition des blocs de l'accueil de l'appelant, et de lui seul. */
  @Authenticated()
  @Put('home/layout')
  @HttpCode(204)
  async saveLayout(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<void> {
    await this.home.saveLayout(principal, parseBody(homeLayoutBody, body).layout)
  }

  @Authenticated()
  @Get('recents')
  async recents(@CurrentPrincipal() principal: Principal): Promise<{ items: HomeRecent[] }> {
    return { items: await this.home.recentViews(principal) }
  }

  /** Une cible inconnue ou illisible répond 404 sans dire laquelle des deux. */
  @Authenticated()
  @Post('recents')
  @HttpCode(204)
  async record(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<void> {
    if (!(await this.home.record(principal, parseBody(recordRecentBody, body)))) {
      throw new NotFoundException()
    }
  }
}
