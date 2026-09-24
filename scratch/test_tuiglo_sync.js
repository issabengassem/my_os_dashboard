const fs = require('fs');
const path = require('path');

const TUIGLO_DIR = 'C:/Bureau/My Business/02-WEBSITE/tuiglo-store';

function updateTuigloProduct(productId, updates = {}) {
  const files = [
    path.join(TUIGLO_DIR, 'data/products/backpacks.ts'),
    path.join(TUIGLO_DIR, 'data/products/lunch-boxes.ts'),
    path.join(TUIGLO_DIR, 'data/products/cross-body-bags.ts')
  ];

  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    let content = fs.readFileSync(file, 'utf8');
    const prodRegex = new RegExp(`(\\{[\\s\\S]*?id:\\s*"${productId}"[\\s\\S]*?\\})`, 'm');
    const match = content.match(prodRegex);
    if (!match) continue;

    let block = match[1];
    let newBlock = block;

    if (updates.nameAr !== undefined) {
      newBlock = newBlock.replace(/name:\s*\{\s*ar:\s*"[^"]*"\s*\}/, `name: { ar: "${updates.nameAr}" }`);
    }
    if (updates.shortDescAr !== undefined) {
      newBlock = newBlock.replace(/shortDescription:\s*\{\s*ar:\s*"[^"]*"\s*\}/, `shortDescription: { ar: "${updates.shortDescAr}" }`);
    }
    if (updates.price !== undefined) {
      newBlock = newBlock.replace(/price:\s*\d+/, `price: ${parseInt(updates.price, 10)}`);
    }

    if (newBlock !== block) {
      content = content.replace(block, newBlock);
      fs.writeFileSync(file, content, 'utf8');
      return { success: true, file, productId };
    }
  }
  return { success: false, error: 'Product not found' };
}

// Test without modifying (or modifying and restoring)
console.log('Update function compiled cleanly.');
