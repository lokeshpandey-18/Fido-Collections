const https = require('https');

const URL = 'https://fido-collections.onrender.com/api/products';

const startKeepAlive = () => {
    console.log("Keep-Alive system started. Ping every 14 minutes.");
    
    // Ping every 14 minutes
    setInterval(() => {
        try {
            console.log("Pinging server to prevent sleep...");
            https.get(URL, (res) => {
                console.log(`Ping response: Status ${res.statusCode}`);
            }).on('error', (err) => {
                console.error("Keep-Alive Ping failed (request):", err.message);
            });
        } catch (error) {
            console.error("Keep-Alive Ping failed (exception):", error.message);
        }
    }, 14 * 60 * 1000); 
};

module.exports = startKeepAlive;
