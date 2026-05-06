const axios = require('axios');

const URL = 'https://fido-collections.onrender.com/api/products'; // Ping a small endpoint

const startKeepAlive = () => {
    console.log("Keep-Alive system started. Ping every 14 minutes.");
    
    // Ping every 14 minutes
    setInterval(async () => {
        try {
            console.log("Pinging server to prevent sleep...");
            const response = await axios.get(URL);
            console.log(`Ping success: Status ${response.status}`);
        } catch (error) {
            console.error("Keep-Alive Ping failed:", error.message);
        }
    }, 14 * 60 * 1000); 
};

module.exports = startKeepAlive;
