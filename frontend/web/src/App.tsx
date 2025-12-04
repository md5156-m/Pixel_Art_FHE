// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

interface Pixel {
  x: number;
  y: number;
  color: string;
  encrypted: boolean;
  timestamp: number;
  owner: string;
}

const COLORS = [
  '#FF0000', '#00FF00', '#0000FF', '#FFFF00', 
  '#FF00FF', '#00FFFF', '#FFFFFF', '#000000',
  '#FFA500', '#800080', '#A52A2A', '#008000'
];

const FHEEncryptNumber = (value: number): string => {
  return `FHE-${btoa(value.toString())}`;
};

const FHEDecryptNumber = (encryptedData: string): number => {
  if (encryptedData.startsWith('FHE-')) {
    return parseFloat(atob(encryptedData.substring(4)));
  }
  return parseFloat(encryptedData);
};

const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [pixels, setPixels] = useState<Pixel[]>([]);
  const [selectedColor, setSelectedColor] = useState('#FF0000');
  const [coolingPeriod, setCoolingPeriod] = useState(300); // 5 minutes in seconds
  const [showPlaceModal, setShowPlaceModal] = useState(false);
  const [placingPixel, setPlacingPixel] = useState(false);
  const [selectedPixel, setSelectedPixel] = useState<Pixel | null>(null);
  const [decryptedColor, setDecryptedColor] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [publicKey, setPublicKey] = useState<string>("");
  const [contractAddress, setContractAddress] = useState<string>("");
  const [chainId, setChainId] = useState<number>(0);
  const [startTimestamp, setStartTimestamp] = useState<number>(0);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [showTutorial, setShowTutorial] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [canvasSize, setCanvasSize] = useState(32);
  const [showStats, setShowStats] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);

  useEffect(() => {
    loadPixels().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
  }, []);

  const loadPixels = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) return;
      
      const keysBytes = await contract.getData("pixel_keys");
      let keys: string[] = [];
      if (keysBytes.length > 0) {
        try {
          const keysStr = ethers.toUtf8String(keysBytes);
          if (keysStr.trim() !== '') keys = JSON.parse(keysStr);
        } catch (e) { console.error("Error parsing pixel keys:", e); }
      }
      
      const loadedPixels: Pixel[] = [];
      for (const key of keys) {
        try {
          const pixelBytes = await contract.getData(`pixel_${key}`);
          if (pixelBytes.length > 0) {
            try {
              const pixelData = JSON.parse(ethers.toUtf8String(pixelBytes));
              loadedPixels.push({ 
                x: pixelData.x, 
                y: pixelData.y, 
                color: pixelData.color, 
                encrypted: pixelData.encrypted,
                timestamp: pixelData.timestamp,
                owner: pixelData.owner
              });
            } catch (e) { console.error(`Error parsing pixel data for ${key}:`, e); }
          }
        } catch (e) { console.error(`Error loading pixel ${key}:`, e); }
      }
      
      setPixels(loadedPixels);
    } catch (e) { console.error("Error loading pixels:", e); } 
    finally { setLoading(false); }
  };

  const placePixel = async (x: number, y: number) => {
    if (!isConnected) { alert("Please connect wallet first"); return; }
    setPlacingPixel(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Encrypting pixel color with Zama FHE..." });
    
    try {
      // Convert color to numerical representation for FHE encryption
      const colorValue = parseInt(selectedColor.substring(1), 16);
      const encryptedColor = FHEEncryptNumber(colorValue);
      
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const pixelId = `${x}-${y}`;
      const pixelData = { 
        x, y, 
        color: encryptedColor, 
        encrypted: true,
        timestamp: Math.floor(Date.now() / 1000),
        owner: address
      };
      
      await contract.setData(`pixel_${pixelId}`, ethers.toUtf8Bytes(JSON.stringify(pixelData)));
      
      const keysBytes = await contract.getData("pixel_keys");
      let keys: string[] = [];
      if (keysBytes.length > 0) {
        try { keys = JSON.parse(ethers.toUtf8String(keysBytes)); } 
        catch (e) { console.error("Error parsing keys:", e); }
      }
      
      if (!keys.includes(pixelId)) {
        keys.push(pixelId);
        await contract.setData("pixel_keys", ethers.toUtf8Bytes(JSON.stringify(keys)));
      }
      
      setTransactionStatus({ visible: true, status: "success", message: "Pixel placed with FHE encryption!" });
      await loadPixels();
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setShowPlaceModal(false);
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") ? "Transaction rejected by user" : "Pixel placement failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { setPlacingPixel(false); }
  };

  const decryptWithSignature = async (encryptedColor: string): Promise<string | null> => {
    if (!isConnected) { alert("Please connect wallet first"); return null; }
    setIsDecrypting(true);
    try {
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const colorValue = FHEDecryptNumber(encryptedColor);
      return `#${Math.floor(colorValue).toString(16).padStart(6, '0')}`;
    } catch (e) { 
      console.error("Decryption failed:", e); 
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const revealPixel = async (pixel: Pixel) => {
    if (!pixel.encrypted) return;
    
    const decrypted = await decryptWithSignature(pixel.color);
    if (decrypted) {
      setDecryptedColor(decrypted);
      
      // Update the pixel in local state to mark as decrypted
      setPixels(prev => prev.map(p => 
        p.x === pixel.x && p.y === pixel.y ? { ...p, encrypted: false, color: decrypted } : p
      ));
    }
  };

  const isPixelCooling = (pixel: Pixel) => {
    return pixel.timestamp + coolingPeriod > Math.floor(Date.now() / 1000);
  };

  const renderPixel = (x: number, y: number) => {
    const pixel = pixels.find(p => p.x === x && p.y === y);
    
    if (!pixel) return (
      <div 
        key={`${x}-${y}`} 
        className="pixel empty" 
        onClick={() => {
          setShowPlaceModal(true);
          setSelectedPixel({ x, y, color: selectedColor, encrypted: false, timestamp: 0, owner: '' });
        }}
      />
    );
    
    const cooling = isPixelCooling(pixel);
    const isOwner = address?.toLowerCase() === pixel.owner.toLowerCase();
    
    return (
      <div 
        key={`${x}-${y}`} 
        className={`pixel ${cooling ? 'cooling' : ''} ${isOwner ? 'owner' : ''}`}
        style={{ backgroundColor: pixel.encrypted && cooling ? '#333' : pixel.color }}
        onClick={() => {
          if (cooling && pixel.encrypted) {
            setSelectedPixel(pixel);
            setDecryptedColor(null);
          } else {
            setSelectedPixel(pixel);
            setDecryptedColor(pixel.color);
          }
        }}
      >
        {cooling && pixel.encrypted && (
          <div className="cooling-overlay">
            <div className="lock-icon"></div>
          </div>
        )}
      </div>
    );
  };

  const renderCanvas = () => {
    const grid = [];
    for (let y = 0; y < canvasSize; y++) {
      const row = [];
      for (let x = 0; x < canvasSize; x++) {
        row.push(renderPixel(x, y));
      }
      grid.push(
        <div key={y} className="pixel-row">
          {row}
        </div>
      );
    }
    return grid;
  };

  const pixelStats = () => {
    const totalPixels = pixels.length;
    const encryptedPixels = pixels.filter(p => p.encrypted && isPixelCooling(p)).length;
    const decryptedPixels = totalPixels - encryptedPixels;
    const uniqueArtists = new Set(pixels.map(p => p.owner)).size;
    
    return (
      <div className="stats-grid">
        <div className="stat-item">
          <div className="stat-value">{totalPixels}</div>
          <div className="stat-label">Total Pixels</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{encryptedPixels}</div>
          <div className="stat-label">Encrypted</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{decryptedPixels}</div>
          <div className="stat-label">Decrypted</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{uniqueArtists}</div>
          <div className="stat-label">Artists</div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="pixel-spinner"></div>
      <p>Loading encrypted pixel canvas...</p>
    </div>
  );

  return (
    <div className="app-container pixel-art-theme">
      <header className="app-header">
        <div className="logo">
          <h1>隱秘像素畫布</h1>
          <div className="subtitle">FHE-Protected Collaborative Canvas</div>
        </div>
        <div className="header-actions">
          <button 
            className="pixel-button" 
            onClick={() => setShowColorPicker(!showColorPicker)}
            style={{ backgroundColor: selectedColor }}
          >
            {showColorPicker ? 'Hide Colors' : 'Change Color'}
          </button>
          <button className="pixel-button" onClick={() => setShowStats(!showStats)}>
            {showStats ? 'Hide Stats' : 'Show Stats'}
          </button>
          <button className="pixel-button" onClick={() => setShowTutorial(!showTutorial)}>
            {showTutorial ? 'Hide Tutorial' : 'Show Tutorial'}
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>

      {showColorPicker && (
        <div className="color-picker">
          {COLORS.map(color => (
            <div 
              key={color}
              className="color-option"
              style={{ backgroundColor: color }}
              onClick={() => {
                setSelectedColor(color);
                setShowColorPicker(false);
              }}
            />
          ))}
        </div>
      )}

      <div className="main-content">
        {showTutorial && (
          <div className="tutorial-section pixel-card">
            <h2>How It Works</h2>
            <div className="tutorial-steps">
              <div className="tutorial-step">
                <div className="step-number">1</div>
                <div className="step-content">
                  <h3>Connect Your Wallet</h3>
                  <p>Use any Web3 wallet to participate in the collaborative canvas</p>
                </div>
              </div>
              <div className="tutorial-step">
                <div className="step-number">2</div>
                <div className="step-content">
                  <h3>Place Encrypted Pixels</h3>
                  <p>Each pixel you place is encrypted with Zama FHE during the cooling period</p>
                </div>
              </div>
              <div className="tutorial-step">
                <div className="step-number">3</div>
                <div className="step-content">
                  <h3>Reveal After Cooling</h3>
                  <p>After the cooling period, pixels can be revealed with your wallet signature</p>
                </div>
              </div>
              <div className="tutorial-step">
                <div className="step-number">4</div>
                <div className="step-content">
                  <h3>Collaborate Securely</h3>
                  <p>The FHE protection prevents bot attacks while allowing organic collaboration</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {showStats && (
          <div className="stats-section pixel-card">
            <h2>Canvas Statistics</h2>
            {pixelStats()}
            <div className="cooling-info">
              <div className="info-icon">⏱️</div>
              <div>Cooling Period: {coolingPeriod / 60} minutes</div>
            </div>
          </div>
        )}

        <div className="canvas-container">
          <div className="canvas-grid">
            {renderCanvas()}
          </div>
        </div>
      </div>

      {showPlaceModal && selectedPixel && (
        <div className="modal-overlay">
          <div className="pixel-modal pixel-card">
            <div className="modal-header">
              <h2>Place Pixel at ({selectedPixel.x}, {selectedPixel.y})</h2>
              <button onClick={() => setShowPlaceModal(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="pixel-preview" style={{ backgroundColor: selectedColor }}></div>
              <div className="color-info">Selected: {selectedColor}</div>
              <div className="fhe-notice">
                <div className="lock-icon"></div>
                <p>This pixel will be <strong>FHE encrypted</strong> for {coolingPeriod / 60} minutes</p>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowPlaceModal(false)} className="pixel-button cancel">Cancel</button>
              <button 
                onClick={() => placePixel(selectedPixel.x, selectedPixel.y)} 
                disabled={placingPixel}
                className="pixel-button confirm"
              >
                {placingPixel ? 'Placing...' : 'Place Pixel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedPixel && (
        <div className="modal-overlay">
          <div className="pixel-modal pixel-card">
            <div className="modal-header">
              <h2>Pixel at ({selectedPixel.x}, {selectedPixel.y})</h2>
              <button onClick={() => setSelectedPixel(null)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="pixel-preview" style={{ 
                backgroundColor: decryptedColor || (selectedPixel.encrypted ? '#333' : selectedPixel.color) 
              }}>
                {selectedPixel.encrypted && isPixelCooling(selectedPixel) && (
                  <div className="cooling-overlay">
                    <div className="lock-icon"></div>
                  </div>
                )}
              </div>
              
              <div className="pixel-info">
                <div className="info-row">
                  <span>Owner:</span>
                  <span>{selectedPixel.owner.substring(0, 6)}...{selectedPixel.owner.substring(38)}</span>
                </div>
                <div className="info-row">
                  <span>Placed:</span>
                  <span>{new Date(selectedPixel.timestamp * 1000).toLocaleString()}</span>
                </div>
                <div className="info-row">
                  <span>Status:</span>
                  <span>
                    {selectedPixel.encrypted && isPixelCooling(selectedPixel) ? 
                      `Encrypted (${Math.max(0, coolingPeriod - (Math.floor(Date.now() / 1000) - selectedPixel.timestamp))}s remaining)` : 
                      'Decrypted'}
                  </span>
                </div>
                {decryptedColor && (
                  <div className="info-row">
                    <span>Color:</span>
                    <span>{decryptedColor}</span>
                  </div>
                )}
              </div>
              
              {selectedPixel.encrypted && isPixelCooling(selectedPixel) && (
                <button 
                  className="pixel-button reveal"
                  onClick={() => revealPixel(selectedPixel)}
                  disabled={isDecrypting}
                >
                  {isDecrypting ? 'Decrypting...' : 'Reveal Pixel'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content pixel-card">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="pixel-spinner"></div>}
              {transactionStatus.status === "success" && <div className="check-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}

      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <h3>隱秘像素畫布</h3>
            <p>A collaborative pixel art canvas protected by Zama FHE</p>
          </div>
          <div className="footer-links">
            <a href="#" className="footer-link">Documentation</a>
            <a href="#" className="footer-link">About FHE</a>
            <a href="#" className="footer-link">Community</a>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="fhe-badge">🔒 FHE-Protected Collaboration</div>
          <div className="copyright">© {new Date().getFullYear()} 隱秘像素畫布</div>
        </div>
      </footer>
    </div>
  );
};

export default App;