// SPDX-License-Identifier: AGPL-3.0-or-later
// Terms of use and sale — English version. The French text (cgu-fr.ts) prevails in case of conflict.
// Coordinates come from the settings (back-office), never from this file.

import type { CguDoc } from './types';

export const CGU_EN: CguDoc = {
  title: 'Terms of use and sale',
  updated: '2026-12-07',
  intro: [
    'These terms and conditions (the “Terms”) govern access to The Swamp ticketing website (the “Ticketing Platform”) and the purchase of tickets for events organised by {legal_name} (the “Organiser”).',
    'By using the Ticketing Platform or buying a ticket, you confirm that you have read and accepted the Terms. If you do not accept them, do not place an order.',
  ],
  summaryTitle: 'In short',
  summary: [
    'One QR code = one entry. Do not share it: whoever presents it at the door is admitted.',
    'A ticket you buy is not refunded if you do not attend, unless the event is cancelled or another case below applies.',
    'Resale is allowed only at a price that does not exceed the price paid for the Ticket, transaction fees included. Copying Tickets and any fraud are prohibited.',
    'The venue rules apply at the door: checks are possible, and entry may be refused without refund if you do not comply.',
    'For a question, a complaint or a legal request, write to {legal_email}.',
  ],
  identityTitle: 'Organiser identity',
  missing: '[to be completed in the settings]',
  sections: [
    {
      title: '1. Definitions',
      body: [
        '- “Ticketing Platform”: the website for selling tickets and the related services (order pages, electronic tickets, emails, entry control).',
        '- “Organiser”: {legal_name}, with its registered office at {address}, company number {company_number}.',
        '- “Event”: a concert, party, festival or other event organised or co-organised by the Organiser and offered for sale through the Ticketing Platform.',
        '- “Venue”: the place where the Event takes place, operated by the Organiser or by a third party named on the Event page.',
        '- “Ticket”: an electronic access right to an Event, identified by a unique code shown as a QR code. One QR code allows one entry.',
        '- “Buyer”: the person who places an Order. “Holder”: the person who uses a Ticket.',
        '- “Order”: all the Tickets selected and validated in a single purchase.',
        '- “Payment Provider”: the licensed payment institution that collects the price on behalf of the Organiser.',
        '- “Venue Rules”: the access and conduct rules displayed at the Venue and on the Event page.',
      ],
    },
    {
      title: '2. Scope and acceptance',
      body: [
        'The Terms apply to any use of the Ticketing Platform and to any Order. They prevail over the Buyer’s general terms, unless the Organiser has agreed otherwise in writing in advance.',
        'The Organiser may amend the Terms. The version that applies to an Order is the one published on the date of that Order, identifiable by its update date.',
        'The Terms are available in French, Dutch and English. In case of discrepancy, the French version prevails.',
      ],
    },
    {
      title: '3. Contact and requests',
      body: [
        'For any question about an Order or a Ticket, any complaint, the exercise of your rights (including personal data and image rights) or any accessibility request, write to {legal_email}.',
        'Please give your Order number and the email address used for the purchase. We reply within a reasonable time, normally within thirty (30) days.',
        'The Organiser’s contact details are shown in the identity above and at the foot of every page of the Ticketing Platform.',
      ],
    },
    {
      title: '4. Use of the Ticketing Platform',
      body: [
        'Browsing the Ticketing Platform is free. The Organiser may suspend or restrict access, in particular for maintenance, security or fraud prevention.',
        'In particular, it is forbidden to: use robots, scripts or harvesting software to buy Tickets or extract data; circumvent quantity or frequency limits; buy Tickets with a view to reselling them above the cap set in section 10; impersonate someone else or enter a third party’s details without their consent; attempt to access the systems of the Ticketing Platform; distribute unlawful or malicious content.',
        'The Organiser may cancel any Order that appears fraudulent or contrary to the Terms, including an Order bought in order to be resold above the cap in section 10. The price paid is then refunded, subject to the checks needed.',
      ],
    },
    {
      title: '5. Capacity and purchase conditions',
      body: [
        'The Buyer declares being legally capable of entering into the contract, that is, being of age or acting with the consent of a legal representative.',
        'Some Events may be restricted to a minimum age or subject to special conditions: these are shown on the Event page. The Organiser or its staff may ask for proof of identity at the door.',
        'The Buyer guarantees the accuracy of the information entered (first and last name, email address and, where applicable, billing details). Tickets are sent to the email address provided: the Organiser is not liable if it is wrong or if messages are filtered by your email provider.',
      ],
    },
    {
      title: '6. Prices, fees and VAT',
      body: [
        'Prices are in euros, all taxes included. The total of the Order is shown before payment. Any fee is shown before the Order is validated.',
        'The applicable VAT rate and, where relevant, the statement of VAT registration or non-registration appear on the invoice.',
        'The applicable price is the one displayed when the Order is validated. If a price changed between opening the page and validating, the Ticketing Platform tells you and you must validate again.',
        'In the event of a manifest pricing error (for example a price clearly unrelated to the prices charged for comparable services), the Organiser may cancel the Order and fully refund the amounts paid, after informing the Buyer.',
      ],
    },
    {
      title: '7. Ordering process and formation of the contract',
      body: [
        'An Order consists of selecting Tickets, entering your details, accepting the Terms and paying. A summary is shown before payment.',
        'The contract is formed when the Payment Provider confirms the payment. A confirmation is shown on screen and sent by email, with the Tickets and, where applicable, the invoice.',
        'During payment, seats are reserved for a limited time (about thirty minutes). If no payment is made within that time, the reservation expires and the seats go back on sale.',
        'If a payment arrives after the reservation has expired, the Order is reinstated if seats are still available; otherwise the payment is refunded in full, automatically and as soon as possible.',
        'If you do not receive the confirmation email within twenty-four hours, check your spam folder, then contact us. The page of your Order stays available through the link you received when buying.',
      ],
    },
    {
      title: '8. Payment',
      body: [
        'Payment is made through a licensed Payment Provider, using the methods offered at the time of purchase (bank card, instant transfer, mobile payment solutions, etc.).',
        'Bank details are entered directly with the Payment Provider. The Ticketing Platform neither receives nor stores them.',
        'Your relationship with the Payment Provider is governed by its own terms. If an amount is debited without a confirmed Order, contact us: the payment will be checked and refunded if necessary.',
      ],
    },
    {
      title: '9. Invoices',
      body: [
        'An invoice is issued after payment. It is available on the Order page and sent by email. No invoice is issued for free Tickets.',
        'If you want an invoice in the name of a company, enter the billing details (name, address, VAT or company number) before validating your Order.',
        'Invoices are numbered without gaps. A billing error is corrected by the Organiser in a traceable way; the original invoice is never deleted.',
        'If a refund is made, the invoice is marked as refunded. It is not deleted.',
      ],
    },
    {
      title: '10. Tickets: format, validity and use',
      body: [
        'Tickets are electronic. Each one carries a unique QR code, shown on the Order page and in the confirmation email. You may present it on a phone or on paper, provided it is readable.',
        'One QR code allows one entry. A Ticket that has already been scanned, cancelled or refunded is no longer valid.',
        'Unless stated otherwise, the Ticket is not personal: anyone who presents it may be admitted. We strongly advise you not to share it.',
        'Resale: a Ticket may be transferred to another person, but never at a price above the price paid for it, transaction fees included. No mark-up is allowed: the cap applies to the total amount paid for the Ticket. Any resale above that cap is prohibited; a Ticket resold in breach of this rule may be cancelled without refund, without prejudice to any legal action.',
        'Any copy, reproduction, alteration, forgery or public distribution of a Ticket is prohibited. The Tickets concerned may be cancelled without refund, without prejudice to any legal action.',
        'The Organiser does not replace lost, stolen or forgotten Tickets. A Ticket whose code cannot be read may be checked by the door team on presentation of the Order; the decision to admit rests with them.',
        'The Ticket is a revocable right of access. It remains the property of the Organiser and is neither a title of ownership nor an assignment of rights.',
      ],
    },
    {
      title: '11. Cancellation, postponement and changes to an Event',
      body: [
        'Cancellation: if the Organiser cancels an Event, the Tickets are refunded, fees included, as soon as possible and at the latest within fourteen (14) days, to the means of payment used. No action is needed on your part.',
        'Postponement: the Tickets remain valid for the new date. If you cannot attend on that date, you may ask for a refund by email within fourteen (14) days of the announcement of the postponement.',
        'Changes: the Organiser may change the programme, timings, running order or performers, and replace an artist who is unavailable. Such changes do not entitle you to a refund, unless the law requires it or the Organiser agrees to one.',
        'Change of venue: if the Event is moved to another venue, the Organiser will inform you. You may ask for a refund within fourteen (14) days of the announcement if the new venue is inaccessible to you.',
        'Interruption: an Event interrupted or shortened for security reasons, force majeure or by decision of the authorities gives no right to a refund, unless the law provides otherwise.',
        'In all cases, the Organiser informs Buyers by email and on the Event page as soon as possible.',
      ],
    },
    {
      title: '12. Right of withdrawal and absence of refund',
      body: [
        'Under the Belgian Code of Economic Law, the fourteen-day right of withdrawal does not apply to leisure services provided on a specific date or for a specific period. Buying a Ticket is therefore final, subject to the refund cases set out in these Terms.',
        'Except in the cases provided for in section 11 or by law, no refund is given: in particular for late arrival, absence, non-use, loss, theft or forgetting of a Ticket, refusal of entry justified by the Venue Rules, or where a Ticket has been shared, copied or resold above the cap in section 10.',
      ],
    },
    {
      title: '13. Entry to the Venue and Venue Rules',
      body: [
        'Entry is subject to the Venue Rules, which are shown on the Event page and at the door. You agree to comply with them.',
        'Security checks may be carried out at the entrance (searching bags and clothing, metal detectors). Entry may be refused to anyone who refuses such a check.',
        'The following are forbidden in the Venue unless authorised in writing: weapons and dangerous or blunt objects, pyrotechnics, drugs and illegal substances, glass containers where the Venue Rules forbid them, objects likely to disturb other attendees, and animals (except assistance dogs). Alcohol is not served to minors.',
        'Compliance with staff instructions and safety rules is mandatory, in particular during an evacuation. Sound levels can be high: ear protection is recommended.',
        'The Organiser or its staff may refuse entry or remove, without refund, anyone who does not comply with the Venue Rules, behaves dangerously, violently, in a discriminatory or hateful way, is clearly under the influence of substances, or refuses to prove their identity or age when asked. This removal does not affect the rights the law grants you.',
        'Leaving the Venue does not entitle you to re-enter, unless the Event page says otherwise.',
        'Minors must be accompanied where the Venue Rules or the law require it.',
      ],
    },
    {
      title: '14. Images, recordings and image rights',
      body: [
        'The Venue may be photographed, filmed or recorded during Events, in particular for promotional, documentary or archive purposes. By attending an Event, you accept that you may appear in such material, unless you object in writing to {legal_email} or tell the staff on site.',
        'Artists may forbid the recording of their performance. Attendees may not broadcast commercial recordings or infringe the image rights or privacy of others.',
        'To request the removal of an image of you or of content published by the Organiser, write to {legal_email}.',
      ],
    },
    {
      title: '15. Personal belongings and liability',
      body: [
        'Personal belongings remain in your care. The Organiser is not liable for their loss, theft or damage, unless fault is proven on its part or on the part of its employees.',
        'You are liable for damage you cause to people, property or the equipment of the Venue, without prejudice to the applicable legal rules.',
        'The Organiser is liable for damage resulting from its own fault or that of its employees, in accordance with the general law and the mandatory rules applicable to consumers.',
        'To the extent permitted by law, the Organiser is not liable for indirect damage, such as travel or accommodation costs, loss of enjoyment or non-material damage linked to the cancellation, postponement or change of an Event, provided the Ticket price has been refunded under these Terms.',
        'The Organiser is not responsible for the statements, performances or content of artists and other performers, nor for the consumption of alcohol or substances by participants, without prejudice to its obligations as organiser towards the public.',
        'Nothing in these Terms limits or excludes the Organiser’s liability for wilful or gross misconduct, personal injury or death, nor the mandatory rights of consumers.',
      ],
    },
    {
      title: '16. Force majeure',
      body: [
        'The Organiser is not liable for a failure caused by force majeure or by an event beyond its control, such as a natural disaster, fire, general power or network failure, strike, administrative or government decision, health measures, an attack or a serious threat to public security.',
        'In that case the Organiser informs Buyers as soon as possible and adapts the solution (postponement, refund) under these Terms or the law.',
      ],
    },
    {
      title: '17. Intellectual property and software',
      body: [
        'The texts, visuals, photographs, logos (including the name “{org_name}”) and other content of the Ticketing Platform are protected by copyright and trademark law. Any unauthorised reproduction, performance or use is forbidden.',
        'The Ticketing Platform runs on free software distributed under the AGPL-3.0-or-later licence. That licence applies to the software’s code; it grants no rights over the Organiser’s trademarks and content.',
      ],
    },
    {
      title: '18. Personal data',
      body: [
        'Data controller: {legal_name}, {address}. Contact: {legal_email}.',
        'Data processed: first and last name, email address, any billing details, Order data (amount, status, Payment Provider reference, without card number), entry-control data (validity and time of a Ticket scan), security log (IP address in hashed form), anonymous page-view counters (per day, per type of page and per concert, with no identifier and no IP address), chosen language.',
        'Purposes and legal bases: performance of the contract (managing Tickets, payment, refunds, entry control); legal obligations (invoicing, accounting, tax); legitimate interest (security, fraud prevention, improving the Ticketing Platform, anonymous audience measurement); consent for any promotional communication, which is never sent without a separate agreement.',
        'Recipients: the authorised staff of the Organiser and its technical processors (hosting, email delivery, Payment Provider), bound by confidentiality and by the GDPR. Your data is not sold or transferred for commercial purposes.',
        'Retention: for as long as needed to manage your Order, refunds and any dispute. Accounting and tax data are kept for the legal periods. Data no longer needed is deleted or anonymised.',
        'Your rights: access, rectification, erasure, restriction, objection and portability, within the limits set by the General Data Protection Regulation (GDPR). To exercise them, write to {legal_email}; proof of identity may be requested.',
        'Complaints: you may lodge a complaint with the Belgian Data Protection Authority, rue de la Presse 35, 1000 Brussels (www.autoriteprotectiondonnees.be).',
        'Security: the Ticketing Platform applies reasonable technical and organisational measures (encrypted exchanges, access restricted by role, log of sensitive actions, hashed IP addresses). Where processors established outside the European Economic Area are involved, appropriate safeguards are put in place.',
        'No biometric data is collected. Entry control relies on the Ticket code, checked by staff and by the scanner.',
      ],
    },
    {
      title: '19. Cookies and similar technologies',
      body: [
        'The Ticketing Platform uses only strictly necessary cookies: language preference, temporary messages, security and protection against robots. It uses no advertising and no third-party analytics tool.',
        'The bot-protection service (Cloudflare Turnstile), when enabled, may set a technical cookie.',
        'Anonymous audience measurement: an invisible image hosted by the Ticketing Platform counts, each day, per type of page and per concert, the pages viewed. This counting records no IP address and no identifier, and sets no cookie. It takes place only if your browser does not send the “Do Not Track” (DNT) or Global Privacy Control (GPC) signal.',
      ],
    },
    {
      title: '20. Availability of the service and external links',
      body: [
        'The Organiser uses reasonable efforts to keep the Ticketing Platform available, without guaranteeing uninterrupted operation (maintenance, technical incidents).',
        'Published information (programmes, timings, prices) is given for guidance and may change under section 11.',
        'The Ticketing Platform may contain links to third-party sites (social networks, artists, Payment Providers). The Organiser is not responsible for their content.',
      ],
    },
    {
      title: '21. Complaints and mediation',
      body: [
        'Any complaint must be sent in writing to {legal_email}. We aim to reply within thirty (30) days.',
        'Consumers may also use, free of charge, the Belgian Consumer Mediation Service (FPS Economy, economie.fgov.be).',
      ],
    },
    {
      title: '22. Applicable law and competent courts',
      body: [
        'The Terms are governed by Belgian law.',
        'Subject to the mandatory rules on jurisdiction that apply to consumers, the courts of the Brussels judicial district have sole jurisdiction over any dispute with a trader.',
      ],
    },
    {
      title: '23. General provisions',
      body: [
        'If a provision of the Terms is void or unenforceable, the others remain valid.',
        'Failing to rely on a provision at a given time does not waive the right to rely on it later.',
        'The Ticketing Platform’s computer records and those of its Payment Providers are evidence, unless proven otherwise.',
        'The Terms, together with the Venue Rules, form the full set of conditions that apply to buying a Ticket.',
      ],
    },
    {
      title: '24. Updates',
      body: [
        'These Terms may be changed at any time. The version that applies is the one in force on the date of the Order, identifiable by the update date shown at the top of the page.',
      ],
    },
  ],
};
