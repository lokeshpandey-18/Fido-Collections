const sizeOf = require('image-size');
try {
    const dimensions = sizeOf('assets/icon.png');
    console.log('icon.png:', dimensions);
} catch (e) {
    console.log('Error reading icon.png:', e.message);
}

try {
    const dimensions2 = sizeOf('assets/screenshot_desktop.png');
    console.log('screenshot_desktop.png:', dimensions2);
} catch (e) {
    console.log('Error reading screenshot_desktop.png:', e.message);
}

try {
    const dimensions3 = sizeOf('assets/screenshot_mobile.png');
    console.log('screenshot_mobile.png:', dimensions3);
} catch (e) {
    console.log('Error reading screenshot_mobile.png:', e.message);
}
