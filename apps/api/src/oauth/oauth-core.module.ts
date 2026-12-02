// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { McpBearerAuthenticator } from './mcp-bearer.authenticator.js'
import { PersonalTokenAuthenticator } from './personal-token.authenticator.js'

/** L'authentification de `/api/mcp` par le préfixe du jeton, que le garde de session appelle. */
@Global()
@Module({
  providers: [PersonalTokenAuthenticator, McpBearerAuthenticator],
  exports: [McpBearerAuthenticator],
})
export class OAuthCoreModule {}
