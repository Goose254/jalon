/** Clés de cache des intégrations : comptes de service et destinations de l'instance, webhooks sous `webhooks/<projet>`. */
export const INTEGRATION_KEYS = {
  accounts: ['integrations', 'service-accounts'] as const,
  account: (id: string): readonly unknown[] => ['integrations', 'service-accounts', id],
  grants: (id: string): readonly unknown[] => ['integrations', 'service-accounts', id, 'grants'],
  tokens: (id: string): readonly unknown[] => ['integrations', 'service-accounts', id, 'tokens'],
  grantableRoles: ['integrations', 'service-accounts', 'grantable-roles'] as const,
  destinations: ['integrations', 'destinations'] as const,
  webhooks: (projectId: string): readonly unknown[] => ['integrations', 'webhooks', projectId],
  deliveries: (projectId: string, webhookId: string): readonly unknown[] => [
    'integrations',
    'webhooks',
    projectId,
    webhookId,
    'deliveries',
  ],
}
