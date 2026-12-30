/* Agent Hub release notes. Add a new release at the top of this list.
   version is the internal id used to remember dismissal. The panel shows heading and date.
   popup: false lists the release under Release Notes without opening it on Home. */
window.HUB_RELEASES = [
  {
    version: '2026.52',
    heading: 'December 2026 Update',
    date: 'December 30, 2026',
    popup: true,
    features: [
      {
        id: 'agent-hub',
        title: 'New Agent Hub',
        body: 'Agent Hub has a fresh look. You can now search for tools, forms and agents right from Home.',
        image: 'assets/releases/2026-52-agent-hub.jpg?v=3',
        imageAlt: 'Agent Hub Home with Search, tool tiles, and Resources'
      },
      {
        id: 'listing-alerts',
        title: 'Buyer Listing Alerts',
        body: 'You can now send buyers new homes that match their search automatically. Set one up in CRM, and see which homes they save.',
        image: 'assets/releases/2026-52-listing-alerts.jpg?v=3',
        imageAlt: 'Listing Alerts in CRM with sample buyer activity'
      },
      {
        id: 'invoice',
        title: 'Invoices',
        body: 'Create a prefilled invoice from any transaction checklist and save it to the file.'
      }
    ],
    minor: [
      'Pick a preferred escrow company or lender and their details fill in for you.',
      'Office Documents are now in Transaction Center.',
      'Connections in My Profile are simpler to manage.',
      'The Add Client form in CRM is easier to fill out.'
    ]
  }
];
