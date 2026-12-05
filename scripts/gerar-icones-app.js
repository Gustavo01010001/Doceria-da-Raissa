// Gera os ícones do app (o site instalado na tela do celular/PC) em public/app/.
// São duas versões: a da loja (fundo rosa) e a do painel da chef (fundo escuro),
// pra Raissa não confundir as duas na tela do celular.
//
// Mudou o desenho? Rode:  npm run icones-app
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const PASTA = path.join(__dirname, '../public/app');

// O cupcake vem do mesmo desenho da logo que aparece no site (views/partials/logo-cupcake.ejs)
const ARQUIVO_LOGO = path.join(__dirname, '../views/partials/logo-cupcake.ejs');
function cupcake() {
    return fs.readFileSync(ARQUIVO_LOGO, 'utf8')
        .replace(/<%#[\s\S]*?%>/g, '')
        .replace(/^[\s\S]*?<svg[^>]*>/, '')
        .replace(/<\/svg>[\s\S]*$/, '');
}

const TEMAS = {
    // Loja: rosa-lilás da logo
    loja: `<linearGradient id="fundo" x1="0" y1="0" x2="0" y2="1">
               <stop offset="0" stop-color="#fde8f7"/>
               <stop offset="1" stop-color="#f6cfeb"/>
           </linearGradient>`,
    // Painel: roxo bem escuro, pra Raissa não confundir os dois apps na tela do celular
    painel: `<linearGradient id="fundo" x1="0" y1="0" x2="0" y2="1">
                 <stop offset="0" stop-color="#3d2b58"/>
                 <stop offset="1" stop-color="#1b1328"/>
             </linearGradient>`
};

// cantos: arredonda o fundo (ícone comum). escala: tamanho do cupcake (o "maskable" precisa
// de folga, porque o Android recorta o ícone em círculo ou gota).
function desenho(tema, { cantos = 0, escala = 1 }) {
    // O cupcake ocupa mais ou menos x 42-166 e y 4-181 no quadro de 200: centraliza ele
    const transformar = `translate(256 256) scale(${escala * 2}) translate(-104 -93)`;
    const fundoPainel = tema === 'painel'
        ? `<circle cx="256" cy="256" r="${Math.round(192 * escala)}" fill="#fbdcf1"/>`
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
        <defs>${TEMAS[tema]}</defs>
        <rect width="512" height="512" rx="${cantos}" fill="url(#fundo)"/>
        ${fundoPainel}
        <g transform="${transformar}">${cupcake()}</g>
    </svg>`;
}

const ARQUIVOS = [
    // [nome, tamanho, opções]
    ['icone-192.png', 192, { cantos: 112, escala: 1.05 }],
    ['icone-512.png', 512, { cantos: 112, escala: 1.05 }],
    ['maskable-512.png', 512, { escala: 0.86 }],
    ['apple-180.png', 180, { escala: 1 }]
];

async function gerar() {
    fs.mkdirSync(PASTA, { recursive: true });
    for (const tema of Object.keys(TEMAS)) {
        for (const [nome, tamanho, opcoes] of ARQUIVOS) {
            const destino = path.join(PASTA, `${tema}-${nome}`);
            await sharp(Buffer.from(desenho(tema, opcoes))).resize(tamanho, tamanho).png({ compressionLevel: 9 }).toFile(destino);
            console.log('Gerado:', path.relative(process.cwd(), destino));
        }
    }
    // Desenho em SVG pra página "sem internet" (vai dentro do HTML, não precisa baixar nada)
    return desenho('loja', { cantos: 112, escala: 1.15 });
}

if (require.main === module) {
    gerar().catch(erro => {
        console.error(erro);
        process.exit(1);
    });
}

module.exports = { desenho };
