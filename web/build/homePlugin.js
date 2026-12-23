import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PlanPage from '../src/pages/PlanPage.jsx';
import HomePage from '../src/pages/HomePage.jsx';

const url = 'https://www.gym-iq.co.za/';
const title = 'GymIQ | Workout Tracker & Calorie Counter for South Africa';
const description = 'Try a food search without an account. Track workouts and meals for free, or add Live Coach, camera form checks and meal photo estimates with GymIQ Premium.';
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
      for (const [variant, label, scene] of [
        ['free', 'Free | Track workouts and meals', 'chest'],
        ['premium', 'Premium | Try the AI coach demo', 'squat'],
        ['compare', 'Free vs Premium | Compare interactive demos', 'chest'],
      ]) {
        const path = url + 'start/' + variant;
        const planHead = `<title>GymIQ ${label}</title>
    <link rel="canonical" href="${path}" />
    <meta name="description" content="${description}" />
    <meta property="og:url" content="${path}" />
    <meta property="og:title" content="GymIQ ${label}" />
    <meta property="og:image" content="${url}scenes/${scene}.webp" />
    <link rel="preload" as="image" href="/scenes/${scene}.webp" />`;
        const markup = renderToStaticMarkup(React.createElement(PlanPage, {variant}));
        this.emitFile({type:'asset', fileName:'plan-'+variant+'.html',
          source:shell.replace(meta, () => planHead).replace(root, () => '<div id="root">'+markup+'</div>')});
      }
      index.source = shell.replace('lang="en"','lang="en-ZA"').replace(meta, () => head)
        .replace(root, () => '<div id="root">'+renderToStaticMarkup(React.createElement(HomePage))+'</div>');
    },
  };
}
