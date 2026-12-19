// Accessibility statement drafts. Structure follows the EU model statement (Implementing Decision
// (EU) 2018/1523) and the information the European Accessibility Act asks of service providers
// (Directive (EU) 2019/882, Annex V): what the service is, how it meets the requirements, known
// limitations, how to give feedback and how to escalate. These are drafts for review, not legal advice.

export const LANGS = ['en', 'de', 'fr', 'es', 'nl', 'it'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', nl: 'Nederlands', it: 'Italiano' };

export type Conformance = 'full' | 'partial' | 'non';

export interface StatementInput {
  lang: Lang;
  orgName: string;
  siteUrl: string;
  serviceDescription: string;
  contactEmail: string;
  contactPhone: string;
  responseDays: number;
  conformance: Conformance;
  limitations: string[]; // rule ids from open issues
  extraLimitations: string;
  authority: string;
  preparedOn: string; // YYYY-MM-DD
  lastTested: string; // YYYY-MM-DD
}

type Dict = {
  title: (org: string) => string;
  intro: (org: string, url: string) => string;
  statusHeading: string;
  status: Record<Conformance, string>;
  standard: string;
  serviceHeading: string;
  limitationsHeading: string;
  limitationsIntro: string;
  limitation: Record<string, string>;
  otherLimitation: string;
  workingOn: string;
  prepHeading: string;
  prep: (prepared: string, tested: string) => string;
  feedbackHeading: string;
  feedback: (days: number) => string;
  email: string;
  phone: string;
  enforcementHeading: string;
  enforcement: (authority: string) => string;
};

const T: Record<Lang, Dict> = {
  en: {
    title: (o) => `Accessibility statement for ${o}`,
    intro: (o, u) => `${o} is committed to making ${u} accessible, in line with the European Accessibility Act (Directive (EU) 2019/882), applicable national law and, for visitors in the United States, the Americans with Disabilities Act.`,
    statusHeading: 'Compliance status',
    status: {
      full: 'This website is fully conformant with WCAG 2.2 level AA.',
      partial: 'This website is partially conformant with WCAG 2.2 level AA. Partially conformant means that some parts of the content do not yet fully meet the standard.',
      non: 'This website is not yet conformant with WCAG 2.2 level AA.',
    },
    standard: 'The standard we apply is the Web Content Accessibility Guidelines (WCAG) 2.2, level AA, which is the basis of the harmonised European standard EN 301 549.',
    serviceHeading: 'Our service',
    limitationsHeading: 'Known limitations',
    limitationsIntro: 'Despite our efforts, the following content is not yet fully accessible:',
    limitation: {
      'color-contrast': 'Some text does not have enough colour contrast with its background.',
      'image-alt': 'Some images do not have a text alternative.',
      'link-name': 'Some links do not have a descriptive name.',
      'button-name': 'Some buttons do not have a descriptive name.',
      label: 'Some form fields are not labelled.',
      'html-has-lang': 'Some pages do not declare their language.',
    },
    otherLimitation: 'Other issues found by automated testing are being reviewed and fixed.',
    workingOn: 'We are working to fix these issues and re-test the website regularly.',
    prepHeading: 'Preparation of this statement',
    prep: (p, t) => `This statement was prepared on ${p}. It is based on a self-assessment that combines automated testing with manual review. The website was last tested on ${t}.`,
    feedbackHeading: 'Feedback and contact',
    feedback: (d) => `If you find an accessibility barrier or need information in another format, please contact us. We aim to respond within ${d} business days.`,
    email: 'Email',
    phone: 'Phone',
    enforcementHeading: 'Enforcement procedure',
    enforcement: (a) => `If you are not satisfied with our response, you can contact the authority responsible for enforcing accessibility requirements${a ? `: ${a}` : ' in your country'}.`,
  },
  de: {
    title: (o) => `Erklärung zur Barrierefreiheit von ${o}`,
    intro: (o, u) => `${o} ist bemüht, ${u} barrierefrei zugänglich zu machen, im Einklang mit dem European Accessibility Act (Richtlinie (EU) 2019/882), dem Barrierefreiheitsstärkungsgesetz (BFSG) und weiterem anwendbarem Recht.`,
    statusHeading: 'Stand der Vereinbarkeit mit den Anforderungen',
    status: {
      full: 'Diese Website ist vollständig mit WCAG 2.2 Stufe AA vereinbar.',
      partial: 'Diese Website ist teilweise mit WCAG 2.2 Stufe AA vereinbar. Teilweise vereinbar bedeutet, dass einige Inhalte die Anforderungen noch nicht vollständig erfüllen.',
      non: 'Diese Website ist noch nicht mit WCAG 2.2 Stufe AA vereinbar.',
    },
    standard: 'Wir orientieren uns an den Web Content Accessibility Guidelines (WCAG) 2.2, Stufe AA, die Grundlage der harmonisierten europäischen Norm EN 301 549 sind.',
    serviceHeading: 'Unsere Dienstleistung',
    limitationsHeading: 'Nicht barrierefreie Inhalte',
    limitationsIntro: 'Trotz unserer Bemühungen sind die folgenden Inhalte noch nicht vollständig barrierefrei:',
    limitation: {
      'color-contrast': 'Einige Texte haben einen zu geringen Farbkontrast zum Hintergrund.',
      'image-alt': 'Einige Bilder haben keinen Alternativtext.',
      'link-name': 'Einige Links haben keine aussagekräftige Bezeichnung.',
      'button-name': 'Einige Schaltflächen haben keine aussagekräftige Bezeichnung.',
      label: 'Einige Formularfelder sind nicht beschriftet.',
      'html-has-lang': 'Bei einigen Seiten ist die Sprache nicht festgelegt.',
    },
    otherLimitation: 'Weitere bei automatisierten Tests gefundene Mängel werden geprüft und behoben.',
    workingOn: 'Wir arbeiten an der Behebung dieser Mängel und testen die Website regelmäßig erneut.',
    prepHeading: 'Erstellung dieser Erklärung',
    prep: (p, t) => `Diese Erklärung wurde am ${p} erstellt. Sie beruht auf einer Selbstbewertung, die automatisierte Tests mit manueller Prüfung verbindet. Die Website wurde zuletzt am ${t} geprüft.`,
    feedbackHeading: 'Feedback und Kontakt',
    feedback: (d) => `Wenn Ihnen Barrieren auffallen oder Sie Informationen in einem anderen Format benötigen, kontaktieren Sie uns bitte. Wir antworten in der Regel innerhalb von ${d} Werktagen.`,
    email: 'E-Mail',
    phone: 'Telefon',
    enforcementHeading: 'Durchsetzungsverfahren',
    enforcement: (a) => `Wenn Sie mit unserer Antwort nicht zufrieden sind, können Sie sich an die zuständige Marktüberwachungsbehörde wenden${a ? `: ${a}` : ''}.`,
  },
  fr: {
    title: (o) => `Déclaration d'accessibilité de ${o}`,
    intro: (o, u) => `${o} s'engage à rendre ${u} accessible, conformément à l'Acte européen sur l'accessibilité (directive (UE) 2019/882) et au droit national applicable.`,
    statusHeading: 'État de conformité',
    status: {
      full: 'Ce site est entièrement conforme aux WCAG 2.2 niveau AA.',
      partial: 'Ce site est partiellement conforme aux WCAG 2.2 niveau AA. Partiellement conforme signifie que certains contenus ne respectent pas encore entièrement la norme.',
      non: "Ce site n'est pas encore conforme aux WCAG 2.2 niveau AA.",
    },
    standard: 'Nous appliquons les Règles pour l’accessibilité des contenus Web (WCAG) 2.2, niveau AA, qui fondent la norme européenne harmonisée EN 301 549.',
    serviceHeading: 'Notre service',
    limitationsHeading: 'Contenus non accessibles',
    limitationsIntro: 'Malgré nos efforts, les contenus suivants ne sont pas encore entièrement accessibles :',
    limitation: {
      'color-contrast': "Certains textes n'ont pas un contraste de couleur suffisant avec leur arrière-plan.",
      'image-alt': "Certaines images n'ont pas d'alternative textuelle.",
      'link-name': "Certains liens n'ont pas d'intitulé explicite.",
      'button-name': "Certains boutons n'ont pas d'intitulé explicite.",
      label: "Certains champs de formulaire n'ont pas d'étiquette.",
      'html-has-lang': "Certaines pages n'indiquent pas leur langue.",
    },
    otherLimitation: "D'autres problèmes détectés par des tests automatisés sont en cours d'examen et de correction.",
    workingOn: 'Nous travaillons à corriger ces problèmes et testons à nouveau le site régulièrement.',
    prepHeading: 'Établissement de cette déclaration',
    prep: (p, t) => `Cette déclaration a été établie le ${p}. Elle repose sur une auto-évaluation combinant des tests automatisés et une vérification manuelle. Le site a été testé pour la dernière fois le ${t}.`,
    feedbackHeading: 'Retour d’information et contact',
    feedback: (d) => `Si vous rencontrez un obstacle ou avez besoin d'une information dans un autre format, contactez-nous. Nous nous efforçons de répondre sous ${d} jours ouvrés.`,
    email: 'E-mail',
    phone: 'Téléphone',
    enforcementHeading: 'Voies de recours',
    enforcement: (a) => `Si notre réponse ne vous satisfait pas, vous pouvez saisir l'autorité chargée du contrôle de l'accessibilité${a ? ` : ${a}` : ''}.`,
  },
  es: {
    title: (o) => `Declaración de accesibilidad de ${o}`,
    intro: (o, u) => `${o} se compromete a hacer accesible ${u}, de conformidad con el Acta Europea de Accesibilidad (Directiva (UE) 2019/882) y la legislación nacional aplicable.`,
    statusHeading: 'Situación de cumplimiento',
    status: {
      full: 'Este sitio web es plenamente conforme con las WCAG 2.2 nivel AA.',
      partial: 'Este sitio web es parcialmente conforme con las WCAG 2.2 nivel AA. Parcialmente conforme significa que algunos contenidos todavía no cumplen plenamente la norma.',
      non: 'Este sitio web todavía no es conforme con las WCAG 2.2 nivel AA.',
    },
    standard: 'Aplicamos las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2, nivel AA, en las que se basa la norma europea armonizada EN 301 549.',
    serviceHeading: 'Nuestro servicio',
    limitationsHeading: 'Contenido no accesible',
    limitationsIntro: 'A pesar de nuestros esfuerzos, el siguiente contenido todavía no es plenamente accesible:',
    limitation: {
      'color-contrast': 'Algunos textos no tienen suficiente contraste de color con el fondo.',
      'image-alt': 'Algunas imágenes no tienen texto alternativo.',
      'link-name': 'Algunos enlaces no tienen un nombre descriptivo.',
      'button-name': 'Algunos botones no tienen un nombre descriptivo.',
      label: 'Algunos campos de formulario no tienen etiqueta.',
      'html-has-lang': 'Algunas páginas no indican su idioma.',
    },
    otherLimitation: 'Otros problemas detectados mediante pruebas automáticas se están revisando y corrigiendo.',
    workingOn: 'Estamos trabajando para corregir estos problemas y volvemos a evaluar el sitio periódicamente.',
    prepHeading: 'Preparación de esta declaración',
    prep: (p, t) => `Esta declaración se preparó el ${p}. Se basa en una autoevaluación que combina pruebas automáticas y revisión manual. El sitio se evaluó por última vez el ${t}.`,
    feedbackHeading: 'Observaciones y contacto',
    feedback: (d) => `Si encuentra alguna barrera o necesita información en otro formato, contacte con nosotros. Intentamos responder en un plazo de ${d} días hábiles.`,
    email: 'Correo electrónico',
    phone: 'Teléfono',
    enforcementHeading: 'Procedimiento de aplicación',
    enforcement: (a) => `Si no está satisfecho con nuestra respuesta, puede dirigirse a la autoridad competente en materia de accesibilidad${a ? `: ${a}` : ''}.`,
  },
  nl: {
    title: (o) => `Toegankelijkheidsverklaring van ${o}`,
    intro: (o, u) => `${o} wil ${u} toegankelijk maken, in overeenstemming met de Europese toegankelijkheidswet (Richtlijn (EU) 2019/882) en de toepasselijke nationale wetgeving.`,
    statusHeading: 'Nalevingsstatus',
    status: {
      full: 'Deze website voldoet volledig aan WCAG 2.2 niveau AA.',
      partial: 'Deze website voldoet gedeeltelijk aan WCAG 2.2 niveau AA. Gedeeltelijk betekent dat sommige onderdelen nog niet volledig aan de norm voldoen.',
      non: 'Deze website voldoet nog niet aan WCAG 2.2 niveau AA.',
    },
    standard: 'Wij hanteren de Web Content Accessibility Guidelines (WCAG) 2.2, niveau AA, de basis van de geharmoniseerde Europese norm EN 301 549.',
    serviceHeading: 'Onze dienst',
    limitationsHeading: 'Niet-toegankelijke inhoud',
    limitationsIntro: 'Ondanks onze inspanningen is de volgende inhoud nog niet volledig toegankelijk:',
    limitation: {
      'color-contrast': 'Sommige teksten hebben onvoldoende kleurcontrast met de achtergrond.',
      'image-alt': 'Sommige afbeeldingen hebben geen tekstalternatief.',
      'link-name': 'Sommige links hebben geen beschrijvende naam.',
      'button-name': 'Sommige knoppen hebben geen beschrijvende naam.',
      label: 'Sommige formuliervelden hebben geen label.',
      'html-has-lang': 'Bij sommige pagina’s is de taal niet aangegeven.',
    },
    otherLimitation: 'Andere problemen uit geautomatiseerde tests worden onderzocht en opgelost.',
    workingOn: 'Wij werken aan het oplossen van deze problemen en testen de website regelmatig opnieuw.',
    prepHeading: 'Opstelling van deze verklaring',
    prep: (p, t) => `Deze verklaring is opgesteld op ${p}. Zij is gebaseerd op een zelfbeoordeling die geautomatiseerde tests combineert met handmatige controle. De website is voor het laatst getest op ${t}.`,
    feedbackHeading: 'Feedback en contact',
    feedback: (d) => `Loopt u tegen een drempel aan of heeft u informatie in een ander formaat nodig? Neem dan contact met ons op. Wij streven ernaar binnen ${d} werkdagen te reageren.`,
    email: 'E-mail',
    phone: 'Telefoon',
    enforcementHeading: 'Handhavingsprocedure',
    enforcement: (a) => `Bent u niet tevreden met onze reactie, dan kunt u zich wenden tot de toezichthouder voor toegankelijkheid${a ? `: ${a}` : ''}.`,
  },
  it: {
    title: (o) => `Dichiarazione di accessibilità di ${o}`,
    intro: (o, u) => `${o} si impegna a rendere accessibile ${u}, in conformità con l'Atto europeo sull'accessibilità (direttiva (UE) 2019/882) e con la normativa nazionale applicabile.`,
    statusHeading: 'Stato di conformità',
    status: {
      full: 'Questo sito è pienamente conforme alle WCAG 2.2 livello AA.',
      partial: 'Questo sito è parzialmente conforme alle WCAG 2.2 livello AA. Parzialmente conforme significa che alcuni contenuti non soddisfano ancora pienamente lo standard.',
      non: 'Questo sito non è ancora conforme alle WCAG 2.2 livello AA.',
    },
    standard: 'Applichiamo le Linee guida per l’accessibilità dei contenuti Web (WCAG) 2.2, livello AA, su cui si basa la norma europea armonizzata EN 301 549.',
    serviceHeading: 'Il nostro servizio',
    limitationsHeading: 'Contenuti non accessibili',
    limitationsIntro: 'Nonostante il nostro impegno, i seguenti contenuti non sono ancora pienamente accessibili:',
    limitation: {
      'color-contrast': 'Alcuni testi non hanno un contrasto di colore sufficiente con lo sfondo.',
      'image-alt': 'Alcune immagini non hanno un testo alternativo.',
      'link-name': 'Alcuni link non hanno un nome descrittivo.',
      'button-name': 'Alcuni pulsanti non hanno un nome descrittivo.',
      label: 'Alcuni campi dei moduli non hanno un’etichetta.',
      'html-has-lang': 'Alcune pagine non indicano la lingua.',
    },
    otherLimitation: 'Altri problemi rilevati dai test automatici sono in fase di verifica e correzione.',
    workingOn: 'Stiamo lavorando per risolvere questi problemi e verifichiamo di nuovo il sito regolarmente.',
    prepHeading: 'Redazione della dichiarazione',
    prep: (p, t) => `La presente dichiarazione è stata redatta il ${p}. Si basa su un'autovalutazione che combina test automatici e verifica manuale. Il sito è stato verificato l'ultima volta il ${t}.`,
    feedbackHeading: 'Feedback e contatti',
    feedback: (d) => `Se incontri un ostacolo o hai bisogno di informazioni in un altro formato, contattaci. Ci impegniamo a rispondere entro ${d} giorni lavorativi.`,
    email: 'E-mail',
    phone: 'Telefono',
    enforcementHeading: 'Procedura di attuazione',
    enforcement: (a) => `Se la nostra risposta non ti soddisfa, puoi rivolgerti all'autorità competente per l'accessibilità${a ? `: ${a}` : ''}.`,
  },
};

export interface StatementSection {
  heading: string;
  paragraphs: string[];
  list?: string[];
}

export interface Statement {
  lang: Lang;
  title: string;
  sections: StatementSection[];
}

export function buildStatement(input: StatementInput): Statement {
  const t = T[input.lang];
  const known = input.limitations.map((r) => t.limitation[r]).filter((x): x is string => Boolean(x));
  const hasOther = input.limitations.some((r) => !t.limitation[r]);
  const extra = input.extraLimitations.split('\n').map((s) => s.trim()).filter(Boolean);
  const items = [...new Set([...known, ...extra, ...(hasOther ? [t.otherLimitation] : [])])];

  const sections: StatementSection[] = [
    { heading: '', paragraphs: [t.intro(input.orgName, input.siteUrl)] },
    { heading: t.statusHeading, paragraphs: [t.status[input.conformance], t.standard] },
  ];
  if (input.serviceDescription.trim()) sections.push({ heading: t.serviceHeading, paragraphs: [input.serviceDescription.trim()] });
  if (input.conformance !== 'full' && items.length) {
    sections.push({ heading: t.limitationsHeading, paragraphs: [t.limitationsIntro], list: items });
    sections.push({ heading: '', paragraphs: [t.workingOn] });
  }
  sections.push({ heading: t.prepHeading, paragraphs: [t.prep(input.preparedOn, input.lastTested)] });
  const contact = [`${t.email}: ${input.contactEmail}`];
  if (input.contactPhone.trim()) contact.push(`${t.phone}: ${input.contactPhone.trim()}`);
  sections.push({ heading: t.feedbackHeading, paragraphs: [t.feedback(input.responseDays)], list: contact });
  sections.push({ heading: t.enforcementHeading, paragraphs: [t.enforcement(input.authority.trim())] });
  return { lang: input.lang, title: t.title(input.orgName), sections };
}

export function statementToText(s: Statement): string {
  const out = [s.title, ''];
  for (const sec of s.sections) {
    if (sec.heading) out.push(sec.heading, '');
    for (const p of sec.paragraphs) out.push(p, '');
    if (sec.list) out.push(...sec.list.map((l) => `- ${l}`), '');
  }
  return out.join('\n').trim() + '\n';
}

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as readonly string[]).includes(v);
}
