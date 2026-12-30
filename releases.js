/* Agent Hub release notes. Add a new release at the top of this list.
   popup: false lists the release under Release Notes without opening it on Home. */
window.HUB_RELEASES = [
  {
    version: '2026.52',
    date: 'December 30, 2026',
    title: 'Platform V2',
    popup: true,
    features: [
      {
        id: 'agent-hub',
        title: 'Redesigned Agent Hub',
        body: 'Home now opens with Search, five tools, Resources, and Branding & Media. Search sits at the top of Home, the tools sit below it, and Branding & Media is under Resources.',
        image: 'assets/releases/2026-52-agent-hub.jpg',
        imageAlt: 'Agent Hub Home with Search, tool tiles, and Resources',
        action: { label: 'Open Home', href: '#/' }
      },
      {
        id: 'listing-alerts',
        title: 'Buyer Listing Alerts',
        body: 'In CRM, create a Listing Alert that sends matching homes to a buyer. Buyers who open the alert stay with you on the website, and homes they heart show in CRM.',
        image: 'assets/releases/2026-52-listing-alerts.jpg',
        imageAlt: 'Listing Alerts in CRM with sample buyer activity',
        action: { label: 'Open CRM', href: 'crm' }
      },
      {
        id: 'invoice',
        title: 'Invoice On A Checklist',
        body: 'A transaction checklist has an Invoice button that opens a General Invoice filled with the property, agent, client, escrow number, and date. Save to Checklist attaches the filled PDF to that file.',
        action: { label: 'Open Transaction Center', href: 'tc' }
      },
      {
        id: 'partners',
        title: 'Preferred Escrow And Lender',
        body: 'When you enter a transaction, choose a preferred escrow company or lender to fill the matching contact fields.',
        action: { label: 'Open Transaction Center', href: 'tc' }
      },
      {
        id: 'office-documents',
        title: 'Office Documents',
        body: 'Transaction Center has Office Documents with Checklists, W9, C.A.R. Legal, and Policies and Procedures.',
        action: { label: 'Open Office Documents', href: 'office-documents' }
      },
      {
        id: 'connections',
        title: 'Connections And Email Connector',
        body: 'My Profile has a simpler Connections list. Email Connector sends from Google, Yahoo, iCloud, Outlook, Hotmail, and MSN.',
        action: { label: 'Open Connections', open: 'connections' }
      }
    ],
    minor: [
      'Add Client groups the form into sections and includes Lead Source.',
      'Profile photos resize automatically when you upload them.',
      'Direct payments from the office appear in My E-Books.'
    ]
  }
];
