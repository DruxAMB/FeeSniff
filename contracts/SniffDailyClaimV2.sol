// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Daily $SNIFF faucet on Robinhood Chain. Non-upgradeable port of the
// original Base SniffDailyClaim (same streak/shield/multiplier logic,
// same external ABI), but a plain contract: immutable token + owner,
// no proxy, no upgrade path.
//
// Funding model: owner seeds it with SNIFF; unclaimed airdrop leftovers
// can be swept into it after the airdrop window closes.

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract SniffDailyClaimV2 {
    IERC20 public immutable sniffToken;
    address public immutable owner;

    uint256 public dailyReward = 100e18;
    uint256 public constant cooldown = 1 days;
    uint256 public constant streakWindow = 2 days;
    uint256 public shieldPrice = 400e18;
    bool public paused;
    bool private _locked;

    mapping(address => uint256) public lastClaimed;
    mapping(address => uint256) public streak;
    mapping(address => uint256) public totalClaimed;
    mapping(address => uint256) public shields;
    mapping(address => bool) private hasClaimed;

    uint256 public totalDistributed;
    uint256 public totalClaimers;

    event Claimed(address indexed user, uint256 amount, uint256 streak, uint256 multiplier);
    event DailyRewardUpdated(uint256 oldReward, uint256 newReward);
    event TokensWithdrawn(address indexed to, uint256 amount);
    event ShieldBought(address indexed user, uint256 amount, uint256 cost);
    event ShieldUsed(address indexed user, uint256 newStreak);
    event ShieldPriceUpdated(uint256 oldPrice, uint256 newPrice);

    error NotOwner();
    error Paused();
    error Reentrant();
    error ZeroAmount();
    error TooSoon();
    error InsufficientPool();
    error TransferFailed();
    error InvalidToken();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_locked) revert Reentrant();
        _locked = true;
        _;
        _locked = false;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    constructor(IERC20 _token) {
        if (address(_token) == address(0)) revert InvalidToken();
        sniffToken = _token;
        owner = msg.sender;
    }

    // ─── Multiplier Logic ───────────────────────────────────
    // Days 1-6 -> 1.0x, 7-13 -> 1.5x, 14-29 -> 2.0x, 30+ -> 3.0x
    function getMultiplier(uint256 _currentStreak) public pure returns (uint256) {
        if (_currentStreak >= 30) return 300;
        if (_currentStreak >= 14) return 200;
        if (_currentStreak >= 7)  return 150;
        return 100;
    }

    function getRewardForStreak(uint256 _currentStreak) public view returns (uint256) {
        return (dailyReward * getMultiplier(_currentStreak)) / 100;
    }

    // ─── Core Claim ─────────────────────────────────────────
    function claim() external nonReentrant whenNotPaused {
        if (block.timestamp < lastClaimed[msg.sender] + cooldown) revert TooSoon();
        if (sniffToken.balanceOf(address(this)) < dailyReward * 3) revert InsufficientPool();

        if (lastClaimed[msg.sender] == 0) {
            streak[msg.sender] = 1;
        } else if (block.timestamp <= lastClaimed[msg.sender] + streakWindow) {
            streak[msg.sender]++;
        } else if (shields[msg.sender] > 0) {
            shields[msg.sender]--;
            streak[msg.sender]++;
            emit ShieldUsed(msg.sender, streak[msg.sender]);
        } else {
            streak[msg.sender] = 1;
        }

        lastClaimed[msg.sender] = block.timestamp;

        uint256 multiplier = getMultiplier(streak[msg.sender]);
        uint256 reward = (dailyReward * multiplier) / 100;

        totalClaimed[msg.sender] += reward;
        totalDistributed += reward;
        if (!hasClaimed[msg.sender]) {
            hasClaimed[msg.sender] = true;
            totalClaimers++;
        }

        if (!sniffToken.transfer(msg.sender, reward)) revert TransferFailed();
        emit Claimed(msg.sender, reward, streak[msg.sender], multiplier);
    }

    // ─── Shields ────────────────────────────────────────────
    function buyShield(uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert ZeroAmount();
        uint256 totalCost = amount * shieldPrice;
        if (!sniffToken.transferFrom(msg.sender, address(this), totalCost)) revert TransferFailed();
        shields[msg.sender] += amount;
        emit ShieldBought(msg.sender, amount, totalCost);
    }

    // ─── View Helpers ───────────────────────────────────────
    function canClaim(address user) external view returns (bool) {
        return block.timestamp >= lastClaimed[user] + cooldown;
    }

    function timeUntilNextClaim(address user) external view returns (uint256) {
        if (lastClaimed[user] == 0) return 0;
        uint256 nextClaim = lastClaimed[user] + cooldown;
        return block.timestamp >= nextClaim ? 0 : nextClaim - block.timestamp;
    }

    function currentStreak(address user) external view returns (uint256) {
        if (lastClaimed[user] != 0 && block.timestamp > lastClaimed[user] + streakWindow && shields[user] == 0) {
            return 0;
        }
        return streak[user];
    }

    function nextReward(address user) external view returns (uint256) {
        uint256 projectedStreak;
        if (lastClaimed[user] == 0 || block.timestamp <= lastClaimed[user] + streakWindow || shields[user] > 0) {
            projectedStreak = streak[user] + 1;
        } else {
            projectedStreak = 1;
        }
        return getRewardForStreak(projectedStreak);
    }

    function contractBalance() external view returns (uint256) {
        return sniffToken.balanceOf(address(this));
    }

    // ─── Owner ──────────────────────────────────────────────
    function setDailyReward(uint256 _reward) external onlyOwner {
        emit DailyRewardUpdated(dailyReward, _reward);
        dailyReward = _reward;
    }

    function setShieldPrice(uint256 _price) external onlyOwner {
        emit ShieldPriceUpdated(shieldPrice, _price);
        shieldPrice = _price;
    }

    function withdrawTokens(uint256 amount) external onlyOwner {
        if (!sniffToken.transfer(owner, amount)) revert TransferFailed();
        emit TokensWithdrawn(owner, amount);
    }

    function pause() external onlyOwner {
        paused = true;
    }

    function unpause() external onlyOwner {
        paused = false;
    }
}
