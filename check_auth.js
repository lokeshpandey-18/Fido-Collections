const crypto = require('crypto');

function hashPassword(password) {
    if (!password) return '';
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedPassword) {
    if (!storedPassword) return false;
    if (!storedPassword.includes(':')) {
        return password === storedPassword;
    }
    const [salt, hash] = storedPassword.split(':');
    const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return hash === verifyHash;
}

const p = "test12345";
const h = hashPassword(p);
console.log("Hash:", h);
console.log("Verify:", verifyPassword(p, h));
console.log("Verify wrong:", verifyPassword("wrong", h));

const fs = require('fs');
const data = JSON.parse(fs.readFileSync('api/data.json'));
const userKeys = Object.keys(data.users || {});
console.log("Number of users:", userKeys.length);
if (userKeys.length > 0) {
    console.log("First user:", data.users[userKeys[0]]);
}
