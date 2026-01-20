# Getting Started with ImaraCoin Development

This guide will help you set up your development environment and start working with ImaraCoin smart contracts.

## Prerequisites

### Required Software

1. **Node.js** (v18 or higher)
   - Download: https://nodejs.org/
   - Verify: `node --version`

2. **Git**
   - Download: https://git-scm.com/
   - Verify: `git --version`

3. **Metamask** (for testing)
   - Install: https://metamask.io/
   - Set up wallet and save seed phrase securely

4. **VS Code** (recommended)
   - Download: https://code.visualstudio.com/
   - Install Solidity extension

### Recommended Knowledge

- Basic JavaScript/Node.js
- Basic understanding of blockchain
- Familiarity with command line
- Understanding of ERC-20 tokens

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/imaracoin/imaracoin.git
cd imaracoin
```

### 2. Install Dependencies

```bash
npm install
```

This will install:
- Hardhat (Ethereum development environment)
- OpenZeppelin contracts
- Testing libraries
- Ethers.js

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` file:

```bash
# For testnet deployment (Mumbai)
MUMBAI_RPC_URL=https://rpc-mumbai.maticvigil.com
PRIVATE_KEY=your_private_key_here  # WITHOUT 0x prefix
POLYGONSCAN_API_KEY=your_api_key   # Get from polygonscan.com

# For gas reporting
REPORT_GAS=true
COINMARKETCAP_API_KEY=optional
```

⚠️ **NEVER commit your .env file!** It contains your private key.

### 4. Get Testnet MATIC

1. Visit [Polygon Faucet](https://faucet.polygon.technology/)
2. Select "Mumbai" network
3. Paste your wallet address
4. Receive free testnet MATIC for gas fees

## Development Workflow

### Step 1: Compile Contracts

```bash
npm run compile
```

Expected output:
```
Compiled 15 Solidity files successfully
```

This creates:
- `/artifacts` - Compiled contract ABIs
- `/cache` - Build cache

### Step 2: Run Tests

```bash
npm test
```

Expected output:
```
  ImaraCoin
    ✓ Should set the correct name and symbol
    ✓ Should mint total supply to deployer
    ... (50+ tests)

  51 passing (5s)
```

#### Run Specific Test File

```bash
npx hardhat test test/ImaraCoin.test.js
```

#### Run Tests with Coverage

```bash
npm run test:coverage
```

This generates a coverage report showing which lines of code are tested.

#### Run Tests with Gas Reporting

```bash
REPORT_GAS=true npm test
```

Shows gas costs for each function call.

### Step 3: Local Blockchain Testing

Start a local Hardhat node:

```bash
npm run node
```

This starts a local blockchain at `http://127.0.0.1:8545/` with:
- 20 test accounts with 10,000 ETH each
- Instant block mining
- Console logging of all transactions

In a new terminal, deploy to local node:

```bash
npx hardhat run scripts/deploy.js --network localhost
```

### Step 4: Deploy to Testnet

#### Mumbai Testnet (Polygon)

```bash
npm run deploy:mumbai
```

Expected output:
```
🚀 Starting ImaraCoin deployment...

📍 Network: mumbai
👤 Deployer: 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb
💰 Balance: 1.5 MATIC

📝 Deploying ImaraCoin...
✅ ImaraCoin deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3

📝 Deploying ImaraCoinStaking...
✅ ImaraCoinStaking deployed to: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512

📊 Deployment Summary:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Total Supply: 1000000000.0 IMC
Deployer Balance: 1000000000.0 IMC
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💾 Deployment info saved to: deployments/mumbai-deployment.json
```

#### Verify Contracts on PolygonScan

```bash
npm run verify:mumbai
```

This makes your contract source code publicly visible and verifiable.

### Step 5: Interact with Deployed Contracts

Use Hardhat console:

```bash
npx hardhat console --network mumbai
```

In the console:

```javascript
// Get contract instance
const ImaraCoin = await ethers.getContractFactory("ImaraCoin");
const imaraCoin = await ImaraCoin.attach("0xYourContractAddress");

// Check balance
const balance = await imaraCoin.balanceOf("0xYourAddress");
console.log("Balance:", ethers.formatEther(balance), "IMC");

// Transfer tokens
await imaraCoin.transfer("0xRecipientAddress", ethers.parseEther("1000"));

// Check total supply
const supply = await imaraCoin.totalSupply();
console.log("Total Supply:", ethers.formatEther(supply), "IMC");
```

## Common Tasks

### Task 1: Transfer Tokens

```javascript
const { ethers } = require("hardhat");

async function main() {
  const imaraCoin = await ethers.getContractAt(
    "ImaraCoin",
    "0xYourContractAddress"
  );

  const tx = await imaraCoin.transfer(
    "0xRecipientAddress",
    ethers.parseEther("1000")
  );
  
  await tx.wait();
  console.log("Transfer complete!");
}

main();
```

### Task 2: Create Vesting Schedule

```javascript
const { ethers } = require("hardhat");

async function main() {
  const imaraCoin = await ethers.getContractAt(
    "ImaraCoin",
    "0xYourContractAddress"
  );

  // 100K tokens, 1-year cliff, 3-year vesting
  const tx = await imaraCoin.createVestingSchedule(
    "0xBeneficiaryAddress",
    ethers.parseEther("100000"),
    365 * 24 * 60 * 60,  // 1 year cliff
    1095 * 24 * 60 * 60  // 3 years total
  );
  
  await tx.wait();
  console.log("Vesting schedule created!");
}

main();
```

### Task 3: Stake Tokens

```javascript
const { ethers } = require("hardhat");

async function main() {
  const imaraCoin = await ethers.getContractAt(
    "ImaraCoin",
    "0xTokenAddress"
  );
  
  const staking = await ethers.getContractAt(
    "ImaraCoinStaking",
    "0xStakingAddress"
  );

  // Approve staking contract
  const amount = ethers.parseEther("10000");
  let tx = await imaraCoin.approve(await staking.getAddress(), amount);
  await tx.wait();

  // Stake in tier 1 (90 days, 12% APY)
  tx = await staking.stake(amount, 1);
  await tx.wait();
  
  console.log("Staked 10,000 IMC!");
}

main();
```

### Task 4: Check Rewards

```javascript
const { ethers } = require("hardhat");

async function main() {
  const [signer] = await ethers.getSigners();
  
  const staking = await ethers.getContractAt(
    "ImaraCoinStaking",
    "0xStakingAddress"
  );

  const rewards = await staking.getUserTotalRewards(signer.address);
  console.log("Pending rewards:", ethers.formatEther(rewards), "IMC");
}

main();
```

## Testing Best Practices

### 1. Write Tests First (TDD)

Before implementing a feature:
1. Write a failing test
2. Implement the feature
3. Ensure test passes

### 2. Test Edge Cases

```javascript
it("Should handle zero transfers", async function () {
  await expect(imaraCoin.transfer(addr1.address, 0)).to.not.be.reverted;
});

it("Should prevent transfer to zero address", async function () {
  await expect(
    imaraCoin.transfer(ethers.ZeroAddress, 100)
  ).to.be.revertedWith("ERC20: transfer to the zero address");
});
```

### 3. Use Fixtures for Clean State

```javascript
async function deployFixture() {
  const [owner, user1, user2] = await ethers.getSigners();
  const Token = await ethers.getContractFactory("ImaraCoin");
  const token = await Token.deploy();
  return { token, owner, user1, user2 };
}

describe("Tests", function () {
  it("Test 1", async function () {
    const { token, user1 } = await loadFixture(deployFixture);
    // Test with fresh state
  });
});
```

## Debugging

### Common Issues

#### 1. "Error: call revert exception"

**Cause**: Transaction reverted (require statement failed)

**Solution**: Check error message in transaction receipt

```javascript
try {
  await imaraCoin.transfer(addr, amount);
} catch (error) {
  console.error(error.message); // Shows revert reason
}
```

#### 2. "Error: insufficient funds"

**Cause**: Not enough MATIC for gas

**Solution**: Get testnet MATIC from faucet

#### 3. "Error: nonce too high"

**Cause**: MetaMask nonce mismatch

**Solution**: Reset MetaMask account (Settings → Advanced → Reset Account)

#### 4. Contract not found

**Cause**: Deployed to wrong network or address incorrect

**Solution**: Check `deployments/` folder for correct address

### Hardhat Console Debugging

```bash
npx hardhat console --network mumbai
```

```javascript
// Check network
await ethers.provider.getNetwork();

// Check balance
await ethers.provider.getBalance("0xAddress");

// Check transaction
await ethers.provider.getTransaction("0xTxHash");

// Get current block
await ethers.provider.getBlockNumber();
```

## Gas Optimization Tips

### 1. Use `calldata` for Read-Only Arrays

```solidity
// ❌ Expensive
function process(uint256[] memory data) external {
    // ...
}

// ✅ Cheaper
function process(uint256[] calldata data) external {
    // ...
}
```

### 2. Pack Variables

```solidity
// ❌ Uses 2 storage slots
uint256 a;
uint128 b;

// ✅ Uses 1 storage slot
uint128 a;
uint128 b;
```

### 3. Use Events for Historical Data

Don't store data on-chain if you only need historical access. Use events and query them off-chain.

## Next Steps

1. **Read the Whitepaper**: [docs/WHITEPAPER.md](WHITEPAPER.md)
2. **Understand Tokenomics**: [docs/TOKENOMICS.md](TOKENOMICS.md)
3. **Review Security**: [docs/SECURITY.md](SECURITY.md)
4. **Join Community**: Discord, Telegram
5. **Contribute**: See [CONTRIBUTING.md](../CONTRIBUTING.md)

## Getting Help

- **Documentation**: Check `/docs` folder
- **Discord**: https://discord.gg/imaracoin
- **GitHub Issues**: Report bugs or ask questions
- **Email**: dev@imaracoin.io

## Additional Resources

### Hardhat Documentation
- https://hardhat.org/getting-started/

### OpenZeppelin Contracts
- https://docs.openzeppelin.com/contracts/

### Ethers.js Documentation
- https://docs.ethers.org/

### Polygon Documentation
- https://docs.polygon.technology/

### Solidity Documentation
- https://docs.soliditylang.org/

---

**Happy Building! 🚀**
