// API Configuration
// Automatically detects the server based on the current hostname
const getApiUrl = () => {
  const hostname = window.location.hostname;
  const port = 5000;
  
  // Use the same hostname as the current page
  // For desktop: localhost -> http://localhost:5000
  // For mobile on network: 192.168.x.x -> http://192.168.x.x:5000
  return `http://${hostname}:${port}`;
};

export const API_BASE_URL = getApiUrl();
