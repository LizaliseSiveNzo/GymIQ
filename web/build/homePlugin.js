import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HomePage from '../src/pages/HomePage.jsx';

const url = 'https://www.gym-iq.co.za/';
const title = 'GymIQ | Workout Tracker & Calorie Counter for South Africa';
const description = 'Log sets, check personal records and track South African foods with GymIQ. Try personalised workouts, meal plans and AI coaching free for 7 days. No card needed.';
const photo = url + 'discover/strength-share.jpg';
const schema = {
  '@context': 'https://schema.org',
  '@graph': [
    {'@type':'WebSite', name:'GymIQ', url, inLanguage:'en-ZA'},
    {'@type':'WebApplication', name:'GymIQ', url, description, image:photo,
      applicationCategory:'HealthApplication', operatingSystem:'Web browser', inLanguage:'en-ZA',
      offers:[
        {'@type':'Offer',name:'GymIQ Free',price:0,priceCurrency:'ZAR'},
        {'@type':'Offer',name:'GymIQ Premium for 30 days',price:100,priceCurrency:'ZAR'}
      ],
    },
  ],
};
const headline = title.replace('&','&amp;');
const head = `<title>${headline}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <link rel="preload" as="image" href="/discover/strength.webp" fetchpriority="high" />
    <meta property="og:title" content="${headline}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="GymIQ" />
    <meta property="og:url" content="${url}" />
    <meta property="og:locale" content="en_ZA" />
    <meta property="og:image" content="${photo}" />
    <meta property="og:image:alt" content="Dumbbell training in a sunlit gym" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${photo}" />
    <script type="application/ld+json">${JSON.stringify(schema)}</script>`;

// Keep the public page and the in-app loading shell separate. Both use the same hashed assets.
export function homePlugin() {
  return {
    name:'gymiq-public-home', enforce:'post', apply:'build',
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      const shell = index.source;
      const meta = /<title>GymIQ<\/title>/;
      const root = /<!-- app-shell -->[\s\S]*?<!-- end-shell -->/;
      if (!meta.test(shell) || !root.test(shell)) this.error('GymIQ HTML template has changed');
      this.emitFile({type:'asset', fileName:'app.html', source:shell.replace(meta,
        '<title>GymIQ</title>\n    <meta name="robots" content="noindex" />')});
      index.source = shell.replace('lang="en"','lang="en-ZA"').replace(meta, () => head)
        .replace(root, () => '<div id="root">'+renderToStaticMarkup(React.createElement(HomePage))+'</div>');
    },
  };
}
