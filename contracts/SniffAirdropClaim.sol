// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Merkle-distribution airdrop claim for new $SNIFF on Robinhood Chain.
// Old Base holders claim with a merkle proof. 9-week window; unclaimed
// tokens sweep back to owner (faucet treasury) after the deadline.
//
// Deploy: constructor takes (tokenAddress, merkleRoot from scripts/build-merkle.ts).
// Fund: owner transfers the airdrop pool into the contract after deploy.

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

library MerkleProof {
    function verify(bytes32[] calldata proof, bytes32 root, bytes32 leaf) internal pure returns (bool) {
        bytes32 computed = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 p = proof[i];
            computed = computed < p
                ? keccak256(abi.encodePacked(computed, p))
                : keccak256(abi.encodePacked(p, computed));
        }
        return computed == root;
    }
}

contract SniffAirdropClaim {
    IERC20 public immutable token;
    bytes32 public immutable merkleRoot;
    uint256 public immutable claimDeadline;
    address public immutable owner;

    mapping(uint256 => uint256) private claimedBitMap;

    event Claimed(uint256 indexed index, address indexed account, uint256 amount);
    event Swept(address indexed to, uint256 amount);

    error NotOwner();
    error AlreadyClaimed();
    error ClaimWindowEnded();
    error ClaimStillOpen();
    error InvalidProof();
    error TransferFailed();

    constructor(IERC20 _token, bytes32 _root) {
        token = _token;
        merkleRoot = _root;
        owner = msg.sender;
        claimDeadline = block.timestamp + 63 days; // 9 weeks
    }

    function isClaimed(uint256 index) public view returns (bool) {
        uint256 word = index / 256;
        uint256 bit = index % 256;
        return (claimedBitMap[word] >> bit) & 1 == 1;
    }

    // `account` is the recipient, not necessarily msg.sender - anyone may
    // submit a claim tx for an eligible wallet (tokens always go to `account`).
    function claim(uint256 index, address account, uint256 amount, bytes32[] calldata proof) external {
        if (block.timestamp > claimDeadline) revert ClaimWindowEnded();
        if (isClaimed(index)) revert AlreadyClaimed();

        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))));
        if (!MerkleProof.verify(proof, merkleRoot, leaf)) revert InvalidProof();

        uint256 word = index / 256;
        claimedBitMap[word] |= (1 << (index % 256));

        if (!token.transfer(account, amount)) revert TransferFailed();
        emit Claimed(index, account, amount);
    }

    // Owner recovers whatever is unclaimed after the window closes.
    function sweep(address to) external {
        if (msg.sender != owner) revert NotOwner();
        if (block.timestamp <= claimDeadline) revert ClaimStillOpen();
        uint256 bal = token.balanceOf(address(this));
        if (!token.transfer(to, bal)) revert TransferFailed();
        emit Swept(to, bal);
    }
}
