/*
 * Textes que le serveur écrit pour une personne, en anglais. Mêmes clés et mêmes variables que le catalogue français.
 */

// -- Imports internes --
import type { Messages } from './messages.fr.js'

export const en: Messages = {
  mail: {
    greeting: 'Hello,',
    preferencesFooter: 'Notification preferences: {url}',
    notificationsOff:
      'You can turn these emails off in the notification preferences of your account.',
    invitation: {
      subject: 'Invitation to join {instance}',
      body: [
        'You have been invited to create your {instance} account. Open the link below to choose your password',
        'and set up an authenticator app:',
        '',
        '{link}',
        '',
        'This link can be used only once and expires on {expiresAt}.',
        '',
        'If you were not expecting this invitation, ignore this message.',
      ],
    },
    reset: {
      subject: 'Reset of your {instance} access',
      body: [
        'An administrator has requested a reset of your {instance} access. Open the link below to choose',
        'a new password and set up a second factor again. Your previous password and second factors',
        'remain valid until the link is used:',
        '',
        '{link}',
        '',
        'This link can be used only once and expires on {expiresAt}.',
        '',
        'If you were not expecting this message, ignore it and let an administrator know.',
      ],
    },
    assigned: {
      subject: 'Ticket assigned: {key}',
      body: ['Ticket {key} has been assigned to you: {title}'],
    },
    mentioned: {
      subject: 'Mention in {key}',
      body: ['You were mentioned in a comment on ticket {key}: {title}'],
    },
    comment: {
      subject: 'New comment on {key}',
      body: ['A comment was added to ticket {key}, which you are watching: {title}'],
    },
    statusChanged: {
      subject: 'Status change of {key}',
      body: ['The status of ticket {key}, which you are watching, has changed: {title}'],
    },
    automation: {
      subject: 'Automation rule on {key}',
      body: ['The automation rule "{rule}" brings ticket {key} to your attention: {title}'],
    },
    pageMentioned: {
      subject: 'Mention in the page {title}',
      body: ['You were mentioned in a comment on the page: {title}'],
    },
    test: {
      subject: '{instance} mail test',
      body: [
        'This message proves that {instance} can send mail. Sent on {sentAt}.',
        '',
        'You can ignore it.',
      ],
    },
    emailChangeConfirm: {
      subject: 'Confirm your new {instance} address',
      body: [
        'This address was given as the new address of an {instance} account. To confirm it, open the link below',
        'from your session; your other sessions will then be closed:',
        '',
        '{link}',
        '',
        'This link can be used only once and expires on {expiresAt}.',
        '',
        'If you did not make this request, ignore this message.',
      ],
    },
    emailChangeNotice: {
      subject: 'Address change requested on {instance}',
      body: [
        'A change of your {instance} account address to {newEmail} has just been requested.',
        'It only takes effect if the link sent to that new address is opened from your session. If you did not make',
        'this request, change your password right away.',
      ],
    },
    digest: {
      subject: 'Summary of your {instance} notifications',
      intro: 'Here is what happened on {instance} since your last summary:',
    },
    guestAttached: {
      subject: '{instance}: a new guest access',
      body: [
        'The team of {instance} can now share items of "{scope}" with you.',
        '',
        'You will receive an email for each shared item. To sign in: {link}',
        '',
        'This link grants no access by itself: it opens the sign-in page.',
      ],
    },
    guestShared: {
      subject: '{instance}: an item was shared with you',
      body: [
        'An item was shared with you on {instance}: {item}',
        '',
        'Sign in to read it: {link}',
        '',
        'This link grants no access by itself: it opens the sign-in page.',
      ],
    },
    guestComment: {
      subject: 'New comment on {key}',
      body: ['A new comment is visible on the ticket {key}: {title}', '', '{text}'],
    },
    guestStatus: {
      subject: 'Status change of {key}',
      body: ['The ticket {key} moved to the status "{status}": {title}'],
    },
    guestFooter: [
      'Sign in to read it: {link}',
      '',
      'To stop receiving these emails, untick "Receive emails" in your guest account.',
    ],
  },
  inbound: {
    untitled: '(no subject)',
    created: {
      subject: 'Ticket created: {key}',
      body: ['Your message created the ticket {key}: {title}', '', '{link}'],
    },
    refusedAttachments: 'Attachments not added: {names}',
    refused: {
      subject: 'Message not processed by {instance}',
      body: [
        'Your message to {instance} was not processed: {reason}',
        '',
        'You can do the same from the application: {link}',
      ],
    },
    reasons: {
      no_permission: 'your account is not allowed to do this in this project.',
      project_disabled: 'this project does not accept messages.',
      unknown_token: 'this address no longer leads to a project.',
      token_invalid: 'this reply address is not valid for your account.',
      token_expired: 'this reply address has expired.',
      issue_missing: 'the ticket no longer exists.',
      issue_archived: 'the ticket is archived.',
      too_large: 'the message is too large.',
      empty_body: 'the message contains no text.',
    },
  },
  guest: {
    pageReference: 'internal page',
    memberReference: 'a team member',
    ticketReference: 'another ticket',
  },
  digest: {
    line: '{date}: {actor}{action} {target}',
    issue: '{key}: {title}',
    actions: {
      assigned: 'assigned you',
      mentioned: 'mentioned you in',
      comment: 'commented on',
      status_changed: 'changed the status of',
      automation: 'Automation rule on',
      page_mentioned: 'mentioned you on the page',
    },
  },
  files: {
    calendar: '{name}-calendar-{from}.ics',
    personalCalendar: 'my-tickets',
    timeExport: '{key}-time-{from}-{to}.csv',
  },
}
