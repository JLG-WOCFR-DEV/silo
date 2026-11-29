/** Assemble la page claude.ai (un seul fichier, sans squelette HTML). */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../dist-artifact/', import.meta.url);
const html = readFileSync(new URL('index.html', dir), 'utf8');
const jsName = readdirSync(new URL('assets/', dir)).filter((f) => f.endsWith('.js'));
if (jsName.length !== 1) throw new Error(`un seul script attendu : ${jsName.join(', ')}`);
const js = readFileSync(new URL(`assets/${jsName[0]}`, dir), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const style = html.match(/<style>[\s\S]*?<\/style>/)[0];
const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];
writeFileSync(
  new URL('silo.html', dir),
  `<meta name="viewport" content="width=device-width,initial-scale=1"><title>SILO</title>\n${style}\n<style>html,body{height:100%}#bcard,#atlas{color-scheme:light dark}</style>\n${body}\n<script type="module">\n${js}\n</script>\n`
);
