// SPDX-License-Identifier: AGPL-3.0-or-later
// Conditions générales d’utilisation et de vente — texte de référence (français).
// Modèle à faire relire par un avocat belge avant publication. Les coordonnées viennent des réglages (back-office),
// jamais de ce fichier : {legal_name}, {address}, {company_number}, {legal_email}, {phone}, {website}.

import type { CguDoc } from './types';

export const CGU_FR: CguDoc = {
  title: 'Conditions générales d’utilisation et de vente',
  updated: '2026-12-07',
  intro: [
    'Les présentes conditions générales (ci-après « les Conditions ») régissent l’accès au site de billetterie The Swamp (ci-après « la Billetterie ») et l’achat de billets pour les événements organisés par {legal_name} (ci-après « l’Organisateur »).',
    'En utilisant la Billetterie ou en achetant un billet, vous reconnaissez avoir lu et accepté les Conditions. Si vous ne les acceptez pas, ne passez pas de commande.',
  ],
  summaryTitle: 'En bref',
  summary: [
    'Un QR code = une entrée. Ne le partagez pas : celui qui le présente à l’entrée est admis.',
    'Un billet acheté n’est pas remboursé en cas d’absence, sauf annulation de l’événement ou autre cas prévu ci-dessous.',
    'La revente d’un billet n’est permise qu’à un prix qui ne dépasse pas son prix d’achat, frais de transaction compris. La reproduction et toute fraude sont interdites.',
    'Le règlement de la salle s’applique à l’entrée : contrôle possible, refus d’accès sans remboursement en cas de non-respect.',
    'Une question, une réclamation ou une demande légale : écrivez à {legal_email}.',
  ],
  identityTitle: 'Identité de l’Organisateur',
  missing: '[à renseigner dans les réglages]',
  sections: [
    {
      title: '1. Définitions',
      body: [
        '- « Billetterie » : le site internet de vente de billets et les services associés (pages de commande, billets électroniques, emails, contrôle d’accès).',
        '- « Organisateur » : {legal_name}, dont le siège est établi à {address}, numéro d’entreprise {company_number}.',
        '- « Événement » : concert, soirée, festival ou autre manifestation organisé ou coorganisé par l’Organisateur et proposé à la vente via la Billetterie.',
        '- « Salle » : le lieu où se déroule l’Événement, exploité par l’Organisateur ou par un tiers mentionné sur la page de l’Événement.',
        '- « Billet » : titre d’accès électronique à un Événement, identifié par un code unique représenté sous forme de QR code. Un QR code permet une seule entrée.',
        '- « Acheteur » : la personne qui passe une Commande. « Titulaire » : la personne qui utilise un Billet.',
        '- « Commande » : l’ensemble des Billets sélectionnés et validés lors d’un même achat.',
        '- « Prestataire de paiement » : l’établissement de paiement agréé qui encaisse le prix pour le compte de l’Organisateur.',
        '- « Règlement de la salle » : les règles d’accès et de conduite affichées à la Salle et sur la page de l’Événement.',
      ],
    },
    {
      title: '2. Champ d’application et acceptation',
      body: [
        'Les Conditions s’appliquent à toute consultation de la Billetterie et à toute Commande. Elles prévalent sur les conditions générales de l’Acheteur, sauf accord écrit préalable de l’Organisateur.',
        'L’Organisateur peut modifier les Conditions. La version applicable à une Commande est celle publiée à la date de cette Commande, identifiable par sa date de mise à jour.',
        'Les Conditions sont disponibles en français, en néerlandais et en anglais. En cas de divergence, la version française fait foi.',
      ],
    },
    {
      title: '3. Contact et demandes',
      body: [
        'Pour toute question sur une Commande ou un Billet, toute réclamation, l’exercice de vos droits (dont les données personnelles et le droit à l’image) ou toute demande d’accessibilité, écrivez à {legal_email}.',
        'Indiquez le numéro de votre Commande et l’adresse email utilisée lors de l’achat. Nous répondons dans un délai raisonnable, en principe dans les trente (30) jours.',
        'Les coordonnées de l’Organisateur figurent dans l’identité ci-dessus et au pied de chaque page de la Billetterie.',
      ],
    },
    {
      title: '4. Accès à la Billetterie et bon usage',
      body: [
        'La consultation de la Billetterie est gratuite. L’Organisateur peut en suspendre ou en restreindre l’accès, notamment pour maintenance, sécurité ou prévention de la fraude.',
        'Il est interdit, notamment : d’utiliser des robots, scripts ou logiciels de collecte pour acheter des Billets ou extraire des données ; de contourner les limites de quantité ou de fréquence ; d’acheter des Billets en vue de les revendre à un prix supérieur au plafond fixé à la section 10 ; d’usurper l’identité d’une autre personne ou de saisir les coordonnées d’un tiers sans son accord ; de tenter d’accéder aux systèmes de la Billetterie ; de diffuser des contenus illicites ou malveillants.',
        'L’Organisateur peut annuler toute Commande qui paraît frauduleuse ou contraire aux Conditions, y compris une Commande achetée pour être revendue au-delà du plafond de la section 10. Le prix payé est alors remboursé, sous réserve des vérifications nécessaires.',
      ],
    },
    {
      title: '5. Capacité et conditions d’achat',
      body: [
        'L’Acheteur déclare être juridiquement capable de conclure le contrat, c’est-à-dire être majeur, ou agir avec l’accord de son représentant légal.',
        'Certains Événements peuvent être réservés à un âge minimum ou soumis à des conditions particulières : elles sont indiquées sur la page de l’Événement. L’Organisateur ou son personnel peut demander une pièce d’identité à l’entrée.',
        'L’Acheteur garantit l’exactitude des informations saisies (nom, prénom, adresse email et, le cas échéant, données de facturation). Les Billets sont envoyés à l’adresse email indiquée : l’Organisateur n’est pas responsable si celle-ci est erronée ou si les messages sont filtrés par votre fournisseur de messagerie.',
      ],
    },
    {
      title: '6. Prix, frais et TVA',
      body: [
        'Les prix sont exprimés en euros, toutes taxes comprises (TTC). Le total de la Commande est affiché avant le paiement. Tout frais éventuel est indiqué avant la validation de la Commande.',
        'Le taux de TVA applicable et, le cas échéant, la mention d’assujettissement ou de non-assujettissement figurent sur la facture.',
        'Le prix applicable est celui affiché au moment de la validation de la Commande. Si un prix a changé entre l’ouverture de la page et la validation, la Billetterie vous le signale et vous devez valider à nouveau.',
        'En cas d’erreur manifeste de prix (par exemple un tarif sans rapport avec ceux pratiqués pour des prestations comparables), l’Organisateur peut annuler la Commande et rembourser intégralement les sommes versées, après en avoir informé l’Acheteur.',
      ],
    },
    {
      title: '7. Processus de commande et formation du contrat',
      body: [
        'La Commande comprend la sélection des Billets, la saisie des coordonnées, l’acceptation des Conditions et le paiement. Un récapitulatif est affiché avant paiement.',
        'Le contrat est conclu lorsque le paiement est confirmé par le Prestataire de paiement. Une confirmation est affichée à l’écran et envoyée par email, avec les Billets et, le cas échéant, la facture.',
        'Pendant le paiement, les places sont réservées pendant une durée limitée (environ trente minutes). Passé ce délai sans paiement, la réservation expire et les places sont remises en vente.',
        'Si le paiement parvient après l’expiration de la réservation, la Commande est rétablie lorsque des places sont encore disponibles ; sinon, le paiement est remboursé intégralement, automatiquement et dans les meilleurs délais.',
        'Si vous ne recevez pas l’email de confirmation dans les vingt-quatre heures, vérifiez vos courriers indésirables, puis contactez-nous. La page de votre Commande reste accessible grâce au lien reçu lors de l’achat.',
      ],
    },
    {
      title: '8. Paiement',
      body: [
        'Le paiement s’effectue par l’intermédiaire d’un Prestataire de paiement agréé, selon les moyens proposés au moment de l’achat (carte bancaire, virement instantané, solutions de paiement mobile, etc.).',
        'Les données bancaires sont saisies directement chez le Prestataire de paiement. La Billetterie ne les reçoit ni ne les conserve.',
        'Les relations avec le Prestataire de paiement sont régies par ses propres conditions. Si un montant est débité sans Commande confirmée, contactez-nous : le paiement sera vérifié et remboursé si nécessaire.',
      ],
    },
    {
      title: '9. Facture',
      body: [
        'Une facture est émise après paiement. Elle est accessible sur la page de la Commande et envoyée par email. Aucune facture n’est émise pour les Billets gratuits.',
        'Si vous souhaitez une facture au nom d’une société, indiquez les coordonnées de facturation (dénomination, adresse, numéro de TVA ou d’entreprise) avant la validation de votre Commande.',
        'Les factures sont numérotées sans interruption. Une erreur de facturation est corrigée par l’Organisateur de manière traçable ; la facture initiale n’est jamais supprimée.',
        'En cas de remboursement, la facture est marquée comme remboursée. Elle n’est pas supprimée.',
      ],
    },
    {
      title: '10. Billets : format, validité et utilisation',
      body: [
        'Les Billets sont électroniques. Chacun porte un QR code unique, affiché sur la page de la Commande et dans l’email de confirmation. Vous pouvez le présenter sur un téléphone ou sur papier, à condition qu’il soit lisible.',
        'Un QR code permet une seule entrée. Un Billet déjà scanné, annulé ou remboursé n’est plus valable.',
        'Sauf mention contraire, le Billet n’est pas nominatif : toute personne qui le présente peut être admise. Il est donc vivement recommandé de ne pas le partager.',
        'Revente : un Billet peut être cédé à une autre personne, mais jamais à un prix supérieur à son prix d’achat, frais de transaction compris. Aucune marge n’est admise : le plafond s’apprécie sur le montant total payé pour le Billet. Toute revente au-delà de ce plafond est interdite ; un Billet revendu en violation de cette règle peut être annulé sans remboursement, sans préjudice d’éventuelles poursuites.',
        'Toute copie, reproduction, modification, falsification ou diffusion publique d’un Billet est interdite. Les Billets concernés peuvent être annulés sans remboursement, sans préjudice d’éventuelles poursuites.',
        'L’Organisateur ne remplace pas les Billets perdus, volés ou oubliés. Un Billet dont le code n’est pas lisible peut être vérifié par l’équipe d’accueil sur présentation de la Commande ; la décision d’admission appartient à celle-ci.',
        'Le Billet est une autorisation d’accès révocable. Il reste la propriété de l’Organisateur et ne constitue ni un titre de propriété ni une cession de droits.',
      ],
    },
    {
      title: '11. Annulation, report et modification d’un Événement',
      body: [
        'Annulation : si l’Organisateur annule un Événement, les Billets sont remboursés, frais éventuels compris, dans les meilleurs délais et au plus tard dans les quatorze (14) jours, sur le moyen de paiement utilisé. Aucune démarche n’est nécessaire.',
        'Report : les Billets restent valables pour la nouvelle date. Si vous ne pouvez pas être présent à cette date, vous pouvez demander le remboursement de vos Billets par email dans les quatorze (14) jours suivant l’annonce du report.',
        'Modification : l’Organisateur peut modifier le programme, les horaires, l’ordre de passage ou les intervenants, et remplacer un artiste en cas d’indisponibilité. Ces modifications ne donnent pas droit à un remboursement, sauf si la loi l’impose ou si l’Organisateur l’accorde.',
        'Changement de lieu : si l’Événement est déplacé vers un autre lieu, l’Organisateur vous en informe. Vous pouvez demander le remboursement dans les quatorze (14) jours suivant l’annonce si le nouveau lieu vous est inaccessible.',
        'Interruption : un Événement interrompu ou écourté pour des raisons de sécurité, de force majeure ou sur décision des autorités ne donne pas lieu à remboursement, sauf disposition légale contraire.',
        'Dans tous les cas, l’Organisateur informe les Acheteurs par email et sur la page de l’Événement, dans les meilleurs délais.',
      ],
    },
    {
      title: '12. Droit de rétractation et absence de remboursement',
      body: [
        'Conformément au Code de droit économique, le droit de renonciation de quatorze jours ne s’applique pas aux prestations de loisirs fournies à une date ou pour une période déterminée. L’achat d’un Billet est donc ferme, sous réserve des cas de remboursement prévus aux présentes.',
        'Sauf dans les cas prévus à la section 11 ou par la loi, aucun remboursement n’est accordé : notamment en cas d’arrivée tardive, d’absence, de non-utilisation, de perte, de vol ou d’oubli d’un Billet, de refus d’accès justifié par le Règlement de la salle, ou lorsqu’un Billet a été partagé, copié ou revendu au-delà du plafond prévu à la section 10.',
      ],
    },
    {
      title: '13. Accès à la Salle et Règlement de la salle',
      body: [
        'L’accès est soumis au Règlement de la salle, consultable sur la page de l’Événement et à l’entrée. Vous vous engagez à le respecter.',
        'Des contrôles de sécurité peuvent être effectués à l’entrée (fouille des sacs et des vêtements, détecteurs de métaux). L’accès peut être refusé à qui refuse ce contrôle.',
        'Sont interdits dans la Salle, sauf autorisation écrite : les armes et objets dangereux ou contondants, les pyrotechnies, les drogues et substances illicites, les récipients en verre si le Règlement de la salle l’interdit, les objets susceptibles de gêner les autres spectateurs, ainsi que les animaux (sauf chien d’assistance). L’alcool n’est pas servi aux mineurs.',
        'Le respect des consignes du personnel et des règles de sécurité est obligatoire, notamment en cas d’évacuation. Les niveaux sonores peuvent être élevés : des protections auditives sont recommandées.',
        'L’Organisateur ou son personnel peut refuser l’accès ou exclure, sans remboursement, toute personne qui ne respecte pas le Règlement de la salle, adopte un comportement dangereux, violent, discriminatoire ou haineux, se trouve manifestement sous l’emprise de substances, ou refuse de justifier de son identité ou de son âge lorsque cela est demandé. Cette exclusion ne fait pas obstacle aux droits que la loi vous reconnaît.',
        'Les sorties ne donnent pas droit à une réadmission, sauf mention contraire sur la page de l’Événement.',
        'Les mineurs doivent être accompagnés lorsque le Règlement de la salle ou la loi l’exige.',
      ],
    },
    {
      title: '14. Images, enregistrements et droit à l’image',
      body: [
        'La Salle peut être photographiée, filmée ou enregistrée lors des Événements, notamment à des fins promotionnelles, documentaires ou d’archive. En assistant à un Événement, vous acceptez de pouvoir apparaître sur ces supports, sauf opposition écrite adressée à {legal_email} ou signalement à l’équipe présente sur place.',
        'Les artistes peuvent interdire l’enregistrement de leur prestation. Les spectateurs ne peuvent pas diffuser de captations à caractère commercial ni porter atteinte au droit à l’image ou à la vie privée d’autrui.',
        'Pour demander le retrait d’une image vous concernant ou de contenus publiés par l’Organisateur, écrivez à {legal_email}.',
      ],
    },
    {
      title: '15. Objets personnels et responsabilité',
      body: [
        'Les effets personnels restent sous votre garde. L’Organisateur n’est pas responsable de leur perte, de leur vol ou de leur détérioration, sauf faute prouvée de sa part ou de celle de ses préposés.',
        'Vous répondez des dommages que vous causez aux personnes, aux biens ou aux équipements de la Salle, sans préjudice des règles légales applicables.',
        'L’Organisateur répond des dommages qui résultent de sa faute ou de celle de ses préposés, conformément au droit commun et aux règles impératives applicables au consommateur.',
        'Dans les limites permises par la loi, l’Organisateur n’est pas responsable des dommages indirects, tels que les frais de déplacement ou d’hébergement, la perte de jouissance ou le préjudice moral liés à l’annulation, au report ou à la modification d’un Événement, dès lors que le prix du Billet a été remboursé dans les conditions prévues aux présentes.',
        'L’Organisateur n’est pas responsable des propos, prestations ou contenus des artistes et intervenants, ni de la consommation d’alcool ou de substances par les participants, sans préjudice de ses obligations d’organisateur envers le public.',
        'Rien dans les présentes ne limite ni n’exclut la responsabilité de l’Organisateur en cas de faute intentionnelle ou lourde, de dommage corporel ou de décès, ni les droits impératifs du consommateur.',
      ],
    },
    {
      title: '16. Force majeure',
      body: [
        'L’Organisateur n’est pas responsable d’un manquement causé par un événement de force majeure ou indépendant de sa volonté, tel qu’une catastrophe naturelle, un incendie, une panne générale d’électricité ou de réseau, une grève, une décision administrative ou des autorités, des mesures sanitaires, un attentat ou une menace sérieuse pour la sécurité publique.',
        'Dans ce cas, l’Organisateur informe les Acheteurs dès que possible et adapte la solution (report, remboursement) dans les conditions prévues aux présentes ou par la loi.',
      ],
    },
    {
      title: '17. Propriété intellectuelle et logiciel',
      body: [
        'Les textes, visuels, photos, logos (notamment le nom « {org_name} ») et autres contenus de la Billetterie sont protégés par le droit d’auteur et le droit des marques. Toute reproduction, représentation ou utilisation non autorisée est interdite.',
        'La Billetterie est propulsée par un logiciel libre distribué sous licence AGPL-3.0-or-later. Cette licence s’applique au code du logiciel ; elle ne confère aucun droit sur les marques et contenus de l’Organisateur.',
      ],
    },
    {
      title: '18. Données personnelles',
      body: [
        'Responsable du traitement : {legal_name}, {address}. Contact : {legal_email}.',
        'Données traitées : nom et prénom, adresse email, données de facturation éventuelles, données de Commande (montant, statut, référence du Prestataire de paiement, sans numéro de carte), données de contrôle d’accès (validité et horodatage du scan d’un Billet), journal de sécurité (adresse IP sous forme hachée), compteurs anonymes de pages consultées (par jour, par type de page et par concert, sans identifiant ni adresse IP), langue choisie.',
        'Finalités et bases légales : exécution du contrat (gestion des Billets, paiement, remboursement, contrôle d’accès) ; obligations légales (facturation, comptabilité, fiscalité) ; intérêt légitime (sécurité, prévention de la fraude, amélioration de la Billetterie, mesure anonyme de la fréquentation) ; consentement pour toute communication promotionnelle, qui n’est jamais envoyée sans accord distinct.',
        'Destinataires : le personnel habilité de l’Organisateur et ses sous-traitants techniques (hébergement, envoi d’emails, Prestataire de paiement), tenus à la confidentialité et au respect du RGPD. Vos données ne sont ni vendues ni cédées à des fins commerciales.',
        'Durées de conservation : le temps nécessaire à la gestion de votre Commande, des remboursements et des litiges éventuels. Les données comptables et fiscales sont conservées pendant les durées légales. Les données devenues inutiles sont supprimées ou anonymisées.',
        'Vos droits : accès, rectification, effacement, limitation, opposition et portabilité, dans les limites prévues par le Règlement général sur la protection des données (RGPD). Pour les exercer, écrivez à {legal_email} ; un justificatif d’identité peut être demandé.',
        'Réclamation : vous pouvez introduire une réclamation auprès de l’Autorité de protection des données, rue de la Presse 35 à 1000 Bruxelles (www.autoriteprotectiondonnees.be).',
        'Sécurité : la Billetterie applique des mesures techniques et organisationnelles raisonnables (chiffrement des échanges, accès restreint par rôles, journal des actions sensibles, adresses IP hachées). Lorsque des sous-traitants situés hors de l’Espace économique européen interviennent, des garanties appropriées sont mises en œuvre.',
        'Aucune donnée biométrique n’est collectée. Le contrôle d’accès repose sur le code du Billet, vérifié par le personnel et par le scanner.',
      ],
    },
    {
      title: '19. Cookies et technologies similaires',
      body: [
        'La Billetterie n’utilise que des témoins strictement nécessaires : préférence de langue, messages temporaires, sécurité et protection contre les robots. Elle n’utilise ni publicité ni outil tiers de mesure d’audience.',
        'Le service de protection contre les robots (Cloudflare Turnstile), lorsqu’il est activé, peut déposer un témoin technique.',
        'Mesure d’audience anonyme : une image invisible hébergée par la Billetterie compte, chaque jour, par type de page et par concert, les pages consultées. Ce comptage n’enregistre aucune adresse IP, aucun identifiant et ne dépose aucun témoin. Il n’a lieu que si votre navigateur n’envoie pas le signal « Ne pas suivre » (DNT) ou Global Privacy Control (GPC).',
      ],
    },
    {
      title: '20. Disponibilité du service et liens externes',
      body: [
        'L’Organisateur met en œuvre des moyens raisonnables pour assurer la disponibilité de la Billetterie, sans garantir un fonctionnement ininterrompu (maintenance, incidents techniques).',
        'Les informations publiées (programmes, horaires, prix) sont données à titre indicatif et peuvent être modifiées dans les conditions de la section 11.',
        'La Billetterie peut contenir des liens vers des sites tiers (réseaux sociaux, artistes, Prestataires de paiement). L’Organisateur n’est pas responsable de leurs contenus.',
      ],
    },
    {
      title: '21. Réclamations et médiation',
      body: [
        'Toute réclamation doit être adressée par écrit à {legal_email}. Nous nous efforçons d’y répondre dans les trente (30) jours.',
        'Le consommateur peut également recourir gratuitement au Service de médiation pour le consommateur (SPF Économie, economie.fgov.be).',
      ],
    },
    {
      title: '22. Droit applicable et tribunaux compétents',
      body: [
        'Les Conditions sont régies par le droit belge.',
        'Sous réserve des règles impératives de compétence applicables aux consommateurs, les tribunaux de l’arrondissement judiciaire de Bruxelles sont seuls compétents pour tout litige avec un professionnel.',
      ],
    },
    {
      title: '23. Dispositions générales',
      body: [
        'Si une stipulation des Conditions est nulle ou inapplicable, les autres restent valables.',
        'Le fait de ne pas se prévaloir à un moment donné d’une stipulation ne vaut pas renonciation à s’en prévaloir ultérieurement.',
        'Les enregistrements informatiques de la Billetterie et de ses Prestataires font foi, sauf preuve contraire.',
        'Les Conditions, complétées par le Règlement de la salle, forment l’ensemble des conditions applicables à l’achat d’un Billet.',
      ],
    },
    {
      title: '24. Mise à jour',
      body: [
        'Les présentes Conditions peuvent être modifiées à tout moment. La version applicable est celle en vigueur à la date de la Commande, identifiable par la date de mise à jour indiquée en haut de page.',
      ],
    },
  ],
};
