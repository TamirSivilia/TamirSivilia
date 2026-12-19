// Plain-language guidance for the axe-core rules agencies meet most often.
// `frequent: true` marks the six failure types that have led the WebAIM Million every year
// since 2019 (low contrast, missing alt text, missing form labels, empty links, empty buttons,
// missing page language). They are also the issues most often named in demand letters.

export interface RuleGuide {
  title: string;
  who: string;
  fix: string;
  before?: string;
  after?: string;
  platforms?: Partial<Record<'WordPress' | 'Shopify' | 'Webflow' | 'Wix' | 'Squarespace', string>>;
  frequent?: boolean;
}

export const RULES: Record<string, RuleGuide> = {
  'color-contrast': {
    title: 'Text does not stand out enough from its background',
    who: 'People with low vision, colour-blind visitors, and anyone reading on a phone in sunlight.',
    fix: 'Make normal text reach a contrast ratio of at least 4.5:1 against its background (3:1 for text 24px and up, or 19px bold). Darken the text or lighten the background; check brand colours once in the theme instead of page by page.',
    before: '<p style="color:#9aa0a6">Free shipping over $50</p>',
    after: '<p style="color:#5f6368">Free shipping over $50</p>',
    platforms: {
      WordPress: 'Change the colour in Appearance → Editor → Styles → Colors so every block inherits it.',
      Shopify: 'Online Store → Themes → Customize → Theme settings → Colors.',
      Webflow: 'Update the colour variable or the class in the Style panel once; every instance updates.',
    },
    frequent: true,
  },
  'image-alt': {
    title: 'Images have no text alternative',
    who: 'Blind visitors using screen readers hear "image" or the file name instead of what the picture shows.',
    fix: 'Give every meaningful image an alt attribute that says what it shows or does. Decorative images get an empty alt (alt="") so screen readers skip them. Product photos should name the product and its key visible detail.',
    before: '<img src="/img/IMG_2041.jpg">',
    after: '<img src="/img/IMG_2041.jpg" alt="Navy linen shirt, front view">',
    platforms: {
      WordPress: 'Media Library → select image → "Alternative Text" field. Fix it in the library so every use inherits it.',
      Shopify: 'Products → select product → click the image → "Add alt text".',
      Webflow: 'Assets panel → gear icon on the image → Alt text. Do not tick "Decorative" for meaningful images.',
      Wix: 'Click the image → Settings → "What\'s in the image?"',
      Squarespace: 'Edit the image block → Design/Content → "Image alt text" or the filename field.',
    },
    frequent: true,
  },
  'link-name': {
    title: 'Links have no readable name',
    who: 'Screen-reader users hear "link" with no idea where it goes; voice-control users cannot say its name to click it.',
    fix: 'Every link needs text a person can read or hear. For icon-only links (social icons, cart, logo), add visually hidden text or an aria-label that says where the link goes.',
    before: '<a href="/cart"><svg>…</svg></a>',
    after: '<a href="/cart" aria-label="Shopping cart, 2 items"><svg aria-hidden="true">…</svg></a>',
    platforms: {
      WordPress: 'For social icon blocks, fill in the "Link label" for each icon.',
      Shopify: 'Theme icons usually live in snippets/icon-*.liquid; add <span class="visually-hidden">…</span> next to the icon in the header or footer section.',
    },
    frequent: true,
  },
  'button-name': {
    title: 'Buttons have no readable name',
    who: 'Screen-reader and voice-control users cannot tell what the button does (menu, close, search, add to cart).',
    fix: 'Put text inside the button, or add an aria-label when it only shows an icon.',
    before: '<button class="menu-toggle"><i class="icon-burger"></i></button>',
    after: '<button class="menu-toggle" aria-label="Open menu" aria-expanded="false"><i class="icon-burger" aria-hidden="true"></i></button>',
    frequent: true,
  },
  label: {
    title: 'Form fields have no label',
    who: 'Screen-reader users do not know what to type; placeholder text disappears as soon as anyone starts typing.',
    fix: 'Connect a visible <label> to every input with for/id. If the design truly has no room, use aria-label, but a visible label is better for everyone.',
    before: '<input type="email" placeholder="Email">',
    after: '<label for="news-email">Email</label>\n<input id="news-email" type="email" autocomplete="email">',
    platforms: {
      WordPress: 'Most form plugins (Gravity Forms, WPForms) have a "Field label visibility" setting; keep labels visible or set to screen-reader only, never "none".',
      Shopify: 'Newsletter and search forms in older themes often lack labels; edit the section file and add a <label class="visually-hidden">.',
    },
    frequent: true,
  },
  'html-has-lang': {
    title: 'The page does not declare its language',
    who: 'Screen readers guess the language and may read English text with a French voice, or the reverse.',
    fix: 'Add a lang attribute to the <html> element (en, de, fr, es, …).',
    before: '<html>',
    after: '<html lang="en">',
    platforms: {
      WordPress: 'Settings → General → Site Language. Themes that hard-code <html> need language_attributes() in header.php.',
      Shopify: 'theme.liquid: <html lang="{{ request.locale.iso_code }}">',
    },
    frequent: true,
  },
  'html-lang-valid': {
    title: 'The page language code is not valid',
    who: 'Screen readers cannot pick the right voice and pronunciation.',
    fix: 'Use a valid BCP 47 language code such as en, en-US, de or fr-CA.',
    before: '<html lang="english">',
    after: '<html lang="en">',
  },
  'document-title': {
    title: 'The page has no title',
    who: 'Screen-reader users hear the title first and use it to tell browser tabs apart.',
    fix: 'Give each page a unique, descriptive <title>, for example "Linen shirts – Acme Store".',
    after: '<title>Linen shirts – Acme Store</title>',
  },
  'input-image-alt': {
    title: 'Image buttons have no text alternative',
    who: 'Screen-reader users cannot tell what the image button submits.',
    fix: 'Add an alt attribute describing the action to <input type="image">.',
    before: '<input type="image" src="go.png">',
    after: '<input type="image" src="go.png" alt="Search">',
  },
  'select-name': {
    title: 'Drop-down menus have no label',
    who: 'Screen-reader users do not know what they are choosing (size, country, quantity).',
    fix: 'Connect a <label> to each <select>, or use aria-label.',
    before: '<select name="size">…</select>',
    after: '<label for="size">Size</label>\n<select id="size" name="size">…</select>',
  },
  'frame-title': {
    title: 'Embedded frames have no title',
    who: 'Screen-reader users meet embedded maps, videos and widgets with no idea what they are.',
    fix: 'Add a title attribute to each <iframe> describing its content.',
    before: '<iframe src="https://www.youtube.com/embed/…"></iframe>',
    after: '<iframe src="https://www.youtube.com/embed/…" title="Video: how to measure your size"></iframe>',
  },
  'aria-hidden-focus': {
    title: 'Hidden content can still receive keyboard focus',
    who: 'Keyboard and screen-reader users land on controls they cannot see or that are announced as nothing.',
    fix: 'Elements inside aria-hidden="true" must not be focusable. Add tabindex="-1" to them, use the inert attribute on closed menus and modals, or remove aria-hidden.',
    before: '<div aria-hidden="true"><a href="/sale">Sale</a></div>',
    after: '<div aria-hidden="true" inert><a href="/sale">Sale</a></div>',
  },
  'aria-required-attr': {
    title: 'ARIA roles are missing required attributes',
    who: 'Assistive technology cannot report the state of custom widgets (sliders, checkboxes, tabs).',
    fix: 'Add the attributes the role requires, for example aria-checked for role="checkbox" and aria-valuenow for role="slider". A native HTML element is usually the simpler fix.',
    before: '<div role="checkbox">Subscribe</div>',
    after: '<label><input type="checkbox"> Subscribe</label>',
  },
  'aria-valid-attr-value': {
    title: 'ARIA attributes have invalid values',
    who: 'Assistive technology may ignore or misreport the element.',
    fix: 'Check the value: aria-expanded takes true or false, and ID references (aria-controls, aria-labelledby) must point to IDs that exist on the page.',
  },
  'aria-allowed-attr': {
    title: 'ARIA attributes are used where they are not allowed',
    who: 'Screen readers may announce wrong or confusing information.',
    fix: 'Remove ARIA attributes that do not apply to the element\'s role, or change the role.',
  },
  'aria-command-name': {
    title: 'Custom buttons or links have no name',
    who: 'Screen-reader users hear "button" with no purpose.',
    fix: 'Give elements with role="button", "link" or "menuitem" a text name or aria-label. Prefer a real <button> or <a>.',
  },
  'aria-input-field-name': {
    title: 'Custom input fields have no name',
    who: 'Screen-reader users do not know what to enter.',
    fix: 'Give elements with role="combobox", "searchbox", "textbox" etc. an aria-label or aria-labelledby.',
  },
  'role-img-alt': {
    title: 'Elements marked as images have no text alternative',
    who: 'Screen-reader users miss information in icons or background images marked role="img".',
    fix: 'Add aria-label or aria-labelledby to elements with role="img".',
    after: '<div role="img" aria-label="5 out of 5 stars">★★★★★</div>',
  },
  'svg-img-alt': {
    title: 'SVG images have no text alternative',
    who: 'Screen-reader users miss logos, charts and meaningful icons.',
    fix: 'Give <svg role="img"> a <title> child or an aria-label. Purely decorative SVGs should get aria-hidden="true" instead.',
    after: '<svg role="img" aria-label="Acme logo">…</svg>',
  },
  'meta-viewport': {
    title: 'Zooming is disabled on mobile',
    who: 'People with low vision cannot pinch to zoom.',
    fix: 'Remove maximum-scale=1 and user-scalable=no from the viewport meta tag.',
    before: '<meta name="viewport" content="width=device-width, maximum-scale=1, user-scalable=no">',
    after: '<meta name="viewport" content="width=device-width, initial-scale=1">',
  },
  'meta-refresh': {
    title: 'The page refreshes or redirects on a timer',
    who: 'People who read slowly or use screen readers lose their place.',
    fix: 'Remove <meta http-equiv="refresh"> with a delay; use a server redirect or let people trigger updates.',
  },
  'list': {
    title: 'Lists contain elements that are not list items',
    who: 'Screen readers announce the wrong number of items or break the list.',
    fix: '<ul> and <ol> may only contain <li>, <script> or <template> children.',
  },
  'listitem': {
    title: 'List items are outside a list',
    who: 'Screen readers cannot tell how many items there are.',
    fix: 'Wrap <li> elements in a <ul> or <ol>.',
  },
  'nested-interactive': {
    title: 'Interactive controls are nested inside each other',
    who: 'Screen readers may skip the inner control; keyboard focus behaves unpredictably.',
    fix: 'Do not put buttons or links inside other buttons or links. Make product cards a single link, with other actions placed beside it.',
  },
  'target-size': {
    title: 'Touch targets are too small or too close together (WCAG 2.2)',
    who: 'People with tremors or limited dexterity, and everyone on a phone, mis-tap.',
    fix: 'Make clickable targets at least 24×24 CSS pixels, or leave enough space around them.',
  },
  'scrollable-region-focusable': {
    title: 'Scrollable areas cannot be reached by keyboard',
    who: 'Keyboard-only users cannot scroll to the content.',
    fix: 'Add tabindex="0" and an accessible name to the scrollable container, or make sure it contains a focusable element.',
  },
  'link-in-text-block': {
    title: 'Links in paragraphs are only distinguished by colour',
    who: 'Colour-blind visitors cannot find the links.',
    fix: 'Underline links inside running text (or give them another non-colour cue).',
  },
  'duplicate-id-aria': {
    title: 'IDs used by labels or ARIA are duplicated',
    who: 'Assistive technology may read the wrong label.',
    fix: 'Every id referenced by for=, aria-labelledby or aria-describedby must be unique on the page.',
  },
  'video-caption': {
    title: 'Videos have no captions',
    who: 'Deaf and hard-of-hearing visitors miss the audio.',
    fix: 'Add a captions track (<track kind="captions">) or use a player with captions enabled.',
  },
  'autocomplete-valid': {
    title: 'Form fields use invalid autocomplete values',
    who: 'People with memory or motor impairments rely on browsers filling in their details.',
    fix: 'Use standard autocomplete tokens such as name, email, tel, street-address, postal-code.',
  },
  'td-headers-attr': {
    title: 'Table cells reference headers that do not exist',
    who: 'Screen-reader users hear the wrong column or row header.',
    fix: 'Make every id listed in a cell\'s headers attribute point to a header cell in the same table.',
  },
};

export function guideFor(ruleId: string): RuleGuide | undefined {
  return RULES[ruleId];
}

export const IMPACT_ORDER = ['critical', 'serious', 'moderate', 'minor'] as const;
export type Impact = (typeof IMPACT_ORDER)[number];
