const fs = require('fs');

let content = fs.readFileSync('product-view.html', 'utf8');

// Use regex to catch any whitespace (including newlines and carriage returns)
const regex = /const colorName = typeof c === 'object' \? c\.name : c;[\s\S]*?const colorCode = typeof c === 'object' \? c\.code : c;/;

const replacement = `const colorName = typeof c === 'object' ? c.name : c;
                let colorCode = typeof c === 'object' ? c.code : c;
                
                // Fallback for default black color picker
                if (colorCode === '#000000' && colorName.toLowerCase().trim() !== 'black') {
                    const cNameLower = colorName.toLowerCase().trim();
                    const customColors = {
                        'pista green': '#93c572', 'mustard': '#ffdb58', 'peach': '#ffe5b4', 'cream': '#fffdd0',
                        'navy blue': '#000080', 'maroon': '#800000', 'olive': '#808000', 'teal': '#008080',
                        'rust': '#b7410e', 'wine': '#722f37', 'magenta': '#ff00ff', 'cyan': '#00ffff'
                    };
                    colorCode = customColors[cNameLower] || cNameLower.split(' ').pop();
                }`;

if (regex.test(content)) {
    content = content.replace(regex, replacement);
    fs.writeFileSync('product-view.html', content);
    console.log('Replaced successfully');
} else {
    console.log('Target string not found');
}
