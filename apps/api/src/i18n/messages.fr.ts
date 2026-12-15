/*
 * Textes que le serveur écrit pour une personne, en français : courriels, résumé quotidien, noms des fichiers exportés.
 * Ce catalogue est la référence : chaque autre langue en reprend exactement les clés et les variables `{nom}`.
 */

export const fr = {
  mail: {
    greeting: 'Bonjour,',
    preferencesFooter: 'Préférences de notification : {url}',
    notificationsOff:
      'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
    invitation: {
      subject: 'Invitation à rejoindre {instance}',
      body: [
        'Vous êtes invité(e) à créer votre compte {instance}. Ouvrez le lien ci-dessous pour choisir votre mot de passe',
        "et configurer une application d'authentification :",
        '',
        '{link}',
        '',
        "Ce lien ne peut servir qu'une fois et expire le {expiresAt}.",
        '',
        "Si vous n'attendiez pas cette invitation, ignorez ce message.",
      ],
    },
    reset: {
      subject: 'Réinitialisation de votre accès {instance}',
      body: [
        'Un administrateur a demandé la réinitialisation de votre accès {instance}. Ouvrez le lien ci-dessous pour choisir',
        "un nouveau mot de passe et configurer à nouveau un second facteur. L'ancien mot de passe et les anciens",
        "seconds facteurs restent valables jusqu'à l'usage du lien :",
        '',
        '{link}',
        '',
        "Ce lien ne peut servir qu'une fois et expire le {expiresAt}.",
        '',
        "Si vous n'attendiez pas ce message, ignorez-le et prévenez un administrateur.",
      ],
    },
    assigned: {
      subject: 'Ticket attribué : {key}',
      body: ['Le ticket {key} vous a été attribué : {title}'],
    },
    mentioned: {
      subject: 'Mention dans {key}',
      body: ['Vous avez été mentionné(e) dans un commentaire du ticket {key} : {title}'],
    },
    comment: {
      subject: 'Nouveau commentaire sur {key}',
      body: ['Un commentaire a été ajouté au ticket {key} que vous observez : {title}'],
    },
    statusChanged: {
      subject: 'Changement de statut de {key}',
      body: ['Le statut du ticket {key} que vous observez a changé : {title}'],
    },
    automation: {
      subject: "Règle d'automatisation sur {key}",
      body: ["La règle d'automatisation « {rule} » vous signale le ticket {key} : {title}"],
    },
    pageMentioned: {
      subject: 'Mention dans la page {title}',
      body: ['Vous avez été mentionné(e) dans un commentaire de la page : {title}'],
    },
    test: {
      subject: 'Essai du courrier de {instance}',
      body: [
        'Ce message prouve que {instance} peut envoyer du courrier. Envoyé le {sentAt}.',
        '',
        "Vous pouvez l'ignorer.",
      ],
    },
    emailChangeConfirm: {
      subject: 'Confirmez votre nouvelle adresse {instance}',
      body: [
        "Cette adresse a été indiquée comme nouvelle adresse d'un compte {instance}. Pour la confirmer, ouvrez le lien ci-dessous",
        'depuis votre session ; vos autres sessions seront alors fermées :',
        '',
        '{link}',
        '',
        "Ce lien ne peut servir qu'une fois et expire le {expiresAt}.",
        '',
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
      ],
    },
    emailChangeNotice: {
      subject: "Changement d'adresse demandé sur {instance}",
      body: [
        "Un changement de l'adresse de votre compte {instance} vers {newEmail} vient d'être demandé.",
        "Il ne prend effet que si le lien envoyé à cette nouvelle adresse est ouvert depuis votre session. Si vous n'êtes pas à l'origine",
        'de cette demande, changez votre mot de passe sans attendre.',
      ],
    },
    digest: {
      subject: 'Résumé de vos notifications {instance}',
      intro: "Voici ce qui s'est passé sur {instance} depuis votre dernier résumé :",
    },
    guestAttached: {
      subject: '{instance} : un nouvel accès invité',
      body: [
        "L'équipe de {instance} peut désormais partager avec vous des éléments de « {scope} ».",
        '',
        'Vous recevrez un courriel à chaque élément partagé. Pour vous connecter : {link}',
        '',
        'Ce lien ne donne accès à rien par lui-même : il ouvre la page de connexion.',
      ],
    },
    guestShared: {
      subject: '{instance} : un élément a été partagé avec vous',
      body: [
        'Un élément a été partagé avec vous sur {instance} : {item}',
        '',
        'Connectez-vous pour le consulter : {link}',
        '',
        'Ce lien ne donne accès à rien par lui-même : il ouvre la page de connexion.',
      ],
    },
    guestComment: {
      subject: 'Nouveau commentaire sur {key}',
      body: ['Un nouveau commentaire est visible sur le ticket {key} : {title}', '', '{text}'],
    },
    guestStatus: {
      subject: 'Changement de statut de {key}',
      body: ['Le ticket {key} est passé au statut « {status} » : {title}'],
    },
    guestFooter: [
      'Connectez-vous pour le consulter : {link}',
      '',
      'Pour ne plus recevoir ces courriels, décochez « Recevoir les courriels » dans votre compte invité.',
    ],
  },
  inbound: {
    untitled: '(sans objet)',
    created: {
      subject: 'Ticket créé : {key}',
      body: ['Votre message a créé le ticket {key} : {title}', '', '{link}'],
    },
    refusedAttachments: 'Pièces jointes non ajoutées : {names}',
    refused: {
      subject: 'Message non traité par {instance}',
      body: [
        "Votre message à {instance} n'a pas été traité : {reason}",
        '',
        "Vous pouvez faire la même chose depuis l'application : {link}",
      ],
    },
    reasons: {
      no_permission: "votre compte n'a pas le droit de le faire sur ce projet.",
      project_disabled: "ce projet n'accepte pas les messages.",
      unknown_token: 'cette adresse ne mène plus à aucun projet.',
      token_invalid: "cette adresse de réponse n'est pas valable pour votre compte.",
      token_expired: 'cette adresse de réponse a expiré.',
      issue_missing: "le ticket n'existe plus.",
      issue_archived: 'le ticket est archivé.',
      too_large: 'le message est trop volumineux.',
      empty_body: 'le message ne contient aucun texte.',
    },
  },
  guest: {
    pageReference: 'page interne',
    memberReference: "un membre de l'équipe",
    ticketReference: 'un autre ticket',
  },
  digest: {
    line: '{date} : {actor}{action} {target}',
    issue: '{key} : {title}',
    actions: {
      assigned: 'vous a attribué',
      mentioned: 'vous a mentionné(e) dans',
      comment: 'a commenté',
      status_changed: 'a changé le statut de',
      automation: "Règle d'automatisation sur",
      page_mentioned: 'vous a mentionné(e) dans la page',
    },
  },
  files: {
    calendar: '{name}-calendrier-{from}.ics',
    personalCalendar: 'mes-tickets',
    timeExport: '{key}-temps-{from}-{to}.csv',
  },
}

/** Forme commune à toutes les langues : les mêmes clés, des textes ou des listes de lignes. */
export type Messages = typeof fr
