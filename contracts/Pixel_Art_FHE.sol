pragma solidity ^0.8.24;
import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract PixelArtFHE is SepoliaConfig {
    using FHE for euint32;
    using FHE for ebool;

    error NotOwner();
    error NotProvider();
    error Paused();
    error CooldownActive();
    error BatchClosed();
    error BatchOpen();
    error InvalidBatch();
    error InvalidStateHash();
    error RequestProcessed();
    error StaleWrite();
    error InvalidConfig();

    event PixelSubmitted(address indexed provider, uint256 x, uint256 y, bytes32 encryptedColor);
    event DecryptionRequested(uint256 indexed requestId, bytes32 stateHash, address requester);
    event DecryptionComplete(uint256 indexed requestId, uint256 batchId, uint256 decryptedSum);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event Paused(address indexed account);
    event Unpaused(address indexed account);
    event CooldownUpdated(uint256 oldInterval, uint256 newInterval);
    event BatchOpened(uint256 indexed batchId, address indexed opener);
    event BatchClosed(uint256 indexed batchId, address indexed closer, bytes32 stateHash);

    bool public paused;
    uint256 public constant MIN_INTERVAL = 5 seconds;
    uint256 public cooldownInterval = 10 seconds;
    uint256 public currentBatchId = 1;
    uint256 public modelVersion = 1;

    mapping(address => bool) public isProvider;
    mapping(address => uint256) public lastActionAt;
    mapping(uint256 => Batch) public batches;
    mapping(uint256 => DecryptionContext) public decryptionContexts;

    struct Pixel {
        euint32 encryptedColor;
        uint256 timestamp;
    }

    struct Batch {
        bool isActive;
        uint256 openedAt;
        uint256 closedAt;
        uint256 pixelCount;
        euint32 encryptedSum;
        mapping(uint256 => Pixel) pixels;
    }

    struct DecryptionContext {
        uint256 modelVersion;
        bytes32 stateHash;
        uint256 batchId;
        bool processed;
        address requester;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!isProvider[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier checkCooldown() {
        if (block.timestamp < lastActionAt[msg.sender] + cooldownInterval) {
            revert CooldownActive();
        }
        _;
    }

    constructor() {
        isProvider[msg.sender] = true;
        owner = msg.sender;
    }

    function submitPixel(
        uint256 x,
        uint256 y,
        euint32 encryptedColor
    ) external onlyProvider whenNotPaused checkCooldown {
        lastActionAt[msg.sender] = block.timestamp;

        Batch storage batch = batches[currentBatchId];
        if (!batch.isActive) revert BatchClosed();

        _requireInitialized(encryptedColor, "encryptedColor");

        uint256 pixelIndex = batch.pixelCount;
        batch.pixels[pixelIndex] = Pixel(encryptedColor, block.timestamp);
        batch.encryptedSum = FHE.add(batch.encryptedSum, encryptedColor);
        batch.pixelCount++;

        emit PixelSubmitted(msg.sender, x, y, FHE.toBytes32(encryptedColor));
    }

    function closeBatch() external onlyOwner whenNotPaused {
        Batch storage batch = batches[currentBatchId];
        if (!batch.isActive) revert BatchClosed();

        batch.isActive = false;
        batch.closedAt = block.timestamp;

        bytes32 stateHash = _hashCiphertextsForBatch(currentBatchId);
        uint256 requestId = FHE.requestDecryption(
            _getBatchCiphertexts(currentBatchId),
            this.onBatchDecrypted.selector
        );

        decryptionContexts[requestId] = DecryptionContext({
        modelVersion: modelVersion,
        stateHash: stateHash,
        batchId: currentBatchId,
        processed: false,
        requester: msg.sender
        });

        emit DecryptionRequested(requestId, stateHash, msg.sender);
        emit BatchClosed(currentBatchId, msg.sender, stateHash);

        currentBatchId++;
        batches[currentBatchId].isActive = true;
        batches[currentBatchId].openedAt = block.timestamp;
    }

    function onBatchDecrypted(
        uint256 requestId,
        bytes memory cleartexts,
        bytes memory proof
    ) public {
        if (decryptionContexts[requestId].processed) revert RequestProcessed();

        DecryptionContext storage context = decryptionContexts[requestId];
        Batch storage batch = batches[context.batchId];

        bytes32 currHash = _hashCiphertextsForBatch(context.batchId);
        if (currHash != context.stateHash) revert InvalidStateHash();

        FHE.checkSignatures(requestId, cleartexts, proof);

        uint256 decryptedSum = abi.decode(cleartexts, (uint256));
        context.processed = true;

        emit DecryptionComplete(requestId, context.batchId, decryptedSum);
    }

    function addProvider(address provider) external onlyOwner {
        isProvider[provider] = true;
        emit ProviderAdded(provider);
    }

    function removeProvider(address provider) external onlyOwner {
        isProvider[provider] = false;
        emit ProviderRemoved(provider);
    }

    function pause() external onlyOwner whenNotPaused {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    function setCooldownInterval(uint256 newInterval) external onlyOwner {
        if (newInterval < MIN_INTERVAL) revert InvalidConfig();
        uint256 oldInterval = cooldownInterval;
        cooldownInterval = newInterval;
        emit CooldownUpdated(oldInterval, newInterval);
    }

    function _hashCiphertextsForBatch(uint256 batchId) internal view returns (bytes32) {
        Batch storage batch = batches[batchId];
        bytes32[] memory cts = new bytes32[](batch.pixelCount);
        for (uint256 i = 0; i < batch.pixelCount; i++) {
            cts[i] = FHE.toBytes32(batch.pixels[i].encryptedColor);
        }
        return keccak256(abi.encode(cts, address(this)));
    }

    function _getBatchCiphertexts(uint256 batchId) internal view returns (bytes32[] memory) {
        Batch storage batch = batches[batchId];
        bytes32[] memory cts = new bytes32[](batch.pixelCount);
        for (uint256 i = 0; i < batch.pixelCount; i++) {
            cts[i] = FHE.toBytes32(batch.pixels[i].encryptedColor);
        }
        return cts;
    }

    function _initIfNeeded(euint32 x) internal pure returns (euint32) {
        if (!FHE.isInitialized(x)) {
            x = FHE.asEuint32(0);
        }
        return x;
    }

    function _requireInitialized(euint32 x, string memory tag) internal pure {
        if (!FHE.isInitialized(x)) {
            revert(string(abi.encodePacked(tag, " not initialized")));
        }
    }
}