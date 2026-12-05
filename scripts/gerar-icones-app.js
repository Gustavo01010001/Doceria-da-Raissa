// Gera os ícones do app (o site instalado na tela do celular/PC) em public/app/.
// São duas versões: a da loja (fundo rosa) e a do painel da chef (fundo escuro),
// pra Raissa não confundir as duas na tela do celular.
//
// Mudou o desenho? Rode:  npm run icones-app
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const PASTA = path.join(__dirname, '../public/app');

// Cupcake desenhado num quadro de 512x512 (centro em 256, 256)
const CUPCAKE = `
    <g>
        <!-- forminha -->
        <path d="M168 300 L344 300 L318 424 Q316 432 308 432 L204 432 Q196 432 194 424 Z" fill="#d81b60"/>
        <path d="M206 300 L218 432 M244 300 L248 432 M268 300 L264 432 M306 300 L294 432" stroke="#ad1457" stroke-width="7" stroke-linecap="round"/>
        <!-- cobertura -->
        <path d="M150 300 Q146 262 186 256 Q188 222 226 220 Q236 186 272 192 Q306 196 304 226 Q340 230 334 262 Q368 268 362 300 Q360 318 340 318 L172 318 Q152 318 150 300 Z" fill="#fff6f9"/>
        <path d="M168 300 Q190 290 214 302 Q238 290 262 302 Q286 290 310 302 Q330 292 348 300" fill="none" stroke="#f8d7e3" stroke-width="7" stroke-linecap="round"/>
        <path d="M200 262 Q226 252 252 262 Q280 252 306 262" fill="none" stroke="#f8d7e3" stroke-width="7" stroke-linecap="round"/>
        <!-- granulado -->
        <rect x="190" y="276" width="22" height="9" rx="4.5" fill="#d81b60" transform="rotate(-25 201 280)"/>
        <rect x="292" y="278" width="22" height="9" rx="4.5" fill="#f9a825" transform="rotate(30 303 282)"/>
        <rect x="240" y="234" width="22" height="9" rx="4.5" fill="#42a5f5" transform="rotate(15 251 238)"/>
        <rect x="248" y="282" width="22" height="9" rx="4.5" fill="#66bb6a" transform="rotate(-60 259 286)"/>
        <rect x="284" y="238" width="20" height="9" rx="4.5" fill="#f06292" transform="rotate(-35 294 242)"/>
        <rect x="212" y="240" width="20" height="9" rx="4.5" fill="#f9a825" transform="rotate(50 222 244)"/>
        <!-- cereja -->
        <path d="M262 168 Q270 140 292 128" fill="none" stroke="#6d4c41" stroke-width="7" stroke-linecap="round"/>
        <circle cx="258" cy="186" r="25" fill="#c2185b"/>
        <circle cx="249" cy="177" r="8" fill="#ffffff" opacity="0.55"/>
    </g>`;

const TEMAS = {
    loja: {
        fundo: `<linearGradient id="fundo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#ffe4ec"/>
                    <stop offset="1" stop-color="#ffb6c1"/>
                </linearGradient>`
    },
    painel: {
        fundo: `<linearGradient id="fundo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#334155"/>
                    <stop offset="1" stop-color="#0f172a"/>
                </linearGradient>`
    }
};

// cantos: arredonda o fundo (ícone comum). escala: tamanho do cupcake (o "maskable" precisa
// de folga, porque o Android recorta o ícone em círculo ou gota).
function desenho(tema, { cantos = 0, escala = 1 }) {
    // O cupcake ocupa de y=128 a y=432: centraliza na altura
    const deslocar = 256 - 280;
    const transformar = `translate(256 256) scale(${escala}) translate(-256 ${-256 + deslocar})`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
        <defs>${TEMAS[tema].fundo}</defs>
        <rect width="512" height="512" rx="${cantos}" fill="url(#fundo)"/>
        <g transform="${transformar}">${CUPCAKE}</g>
    </svg>`;
}

const ARQUIVOS = [
    // [nome, tamanho, opções]
    ['icone-192.png', 192, { cantos: 112, escala: 1.15 }],
    ['icone-512.png', 512, { cantos: 112, escala: 1.15 }],
    ['maskable-512.png', 512, { escala: 1.05 }],
    ['apple-180.png', 180, { escala: 1.05 }]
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
