const fs = require('fs');
const data = JSON.parse(fs.readFileSync('api/data.json'));
const users = data.users || {};
console.log("Total users:", Object.keys(users).length);
for (let email in users) {
    console.log(email, "->", users[email].password);
}
