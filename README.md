# Pixel Art FHE: A Collaborative Canvas

Pixel Art FHE is an innovative collaborative pixel art canvas inspired by r/place, fundamentally powered by **Zama's Fully Homomorphic Encryption (FHE) technology**. This unique platform allows users to engage in collective art creation while ensuring the integrity and security of each pixel placed, making the creative process both thrilling and protective against malicious activities.

## The Challenge of Collaboration

Art creation in a collaborative environment often faces significant threats from organized attacks, such as bot armies that can easily vandalize or disrupt communal efforts. The challenge lies in fostering a genuine, spontaneous community experience without falling victim to large-scale sabotage, threatening the joy of shared creativity.

## The FHE Solution

By integrating **Zama's Fully Homomorphic Encryption** into the pixel placement process, Pixel Art FHE effectively mitigates these risks. Each pixel's color remains encrypted for a cooling period after being placed, rendering it immune to immediate exploitation or disruption. This solution emphasizes community trust and joint creativity while maintaining the unpredictability and excitement of collaborative art-making. Our implementation leverages Zama's open-source libraries like **Concrete**, **TFHE-rs**, and the **zama-fhe SDK**, ensuring that our technology not only provides security but also encourages free and spontaneous creation.

## Key Features

- **Encrypted Pixel Colors:** Each pixel's color is FHE-encrypted during a cooldown period, protecting against malicious acts.
- **Community-Driven Collaboration:** Enhances the joy and spontaneity of art creation by allowing users to collaboratively design a shared canvas.
- **Real-Time Updates:** Every participant can see their contributions and the evolving artwork instantly, adding to the excitement.
- **Dynamic Color Picker:** Users can choose colors from a vibrant palette, making the creative process visually engaging.

## Technology Stack

- **Zama FHE SDK:** The core component for secure and confidential computing.
- **Node.js:** For building the backend services.
- **Hardhat/Foundry:** For smart contract development and testing.

## Directory Structure

```
Pixel_Art_FHE/
├── contracts/
│   ├── Pixel_Art_FHE.sol
├── src/
│   ├── index.js
│   ├── canvas.js
├── public/
│   ├── index.html
│   ├── styles.css
├── package.json
└── README.md
```

## Installation Guide

To set up the Pixel Art FHE project, follow these steps:

1. Ensure that you have **Node.js** and **npm** installed on your machine.
2. Download the project files to your local environment. Ensure you don't use `git clone` or any URLs.
3. Navigate to the project directory in your terminal.
4. Run the following command to install necessary dependencies, including the Zama FHE libraries:

   ```bash
   npm install
   ```

This will pull in all the required packages for running Pixel Art FHE, ensuring you have everything needed for a successful setup.

## Build & Run Guide

Once your environment is set up, you can compile and run the project with the following commands:

1. **Compile Smart Contracts:**

   ```bash
   npx hardhat compile
   ```

2. **Run Tests:**

   ```bash
   npx hardhat test
   ```

3. **Start the Development Server:**

   ```bash
   npm start
   ```

You can now access Pixel Art FHE in your browser and start creating! 

### Example Code Snippet

To demonstrate the main functionality, here’s a snippet showing how a user might place a pixel on the canvas:

```javascript
import { FHE } from 'zama-fhe-sdk';

async function placePixel(x, y, color) {
    const encryptedColor = await FHE.encrypt(color);

    // Call the smart contract's function to place the pixel
    const result = await pixelArtContract.placePixel(x, y, encryptedColor);
    console.log(`Pixel placed at (${x}, ${y}) with encrypted color: ${encryptedColor}`);
}
```

This code encrypts the chosen color using Zama's SDK before sending it to the smart contract for placement, safeguarding against any malicious interference.

## Acknowledgements

**Powered by Zama** – A heartfelt thank you to the Zama team for their pioneering work and the exceptional open-source tools that empower us to build confidential blockchain applications like Pixel Art FHE. Your commitment to advancing secure computation makes projects like ours possible and brings a new era of creativity and collaboration to the digital canvas.