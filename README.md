# ImaraCoin (IMC) 🌍

**"Imara" means strength and stability**

A legitimate, long-term cryptocurrency focused on financial inclusion, payments, and real-world utility in emerging markets.

## 🎯 Vision

ImaraCoin is designed to complement Bitcoin by focusing on:
- **Payments & Remittances**: Low-cost cross-border transfers
- **Savings & Staking**: Attractive APY for long-term holders
- **Financial Inclusion**: Especially targeting emerging markets like Africa
- **Transparency & Security**: Audited code, locked liquidity, no rug pulls

## 📊 Tokenomics

- **Total Supply**: 1,000,000,000 IMC (Fixed, no minting)
- **Blockchain**: Polygon (ERC-20 compatible)
- **Distribution**:
  - 35% Community Rewards
  - 20% Ecosystem Development
  - 15% Liquidity Pool (locked 2 years)
  - 15% Team & Advisors (3-year vesting, 1-year cliff)
  - 10% Treasury (DAO-controlled)
  - 3% Private Sale
  - 2% Public Sale

## 🔒 Security Features

✅ **Fixed supply** - No minting function  
✅ **Anti-whale limits** - Max 2% per transaction, 5% per wallet  
✅ **Vesting contracts** - Team tokens locked on-chain  
✅ **Multisig governance** - 5-of-9 signers  
✅ **OpenZeppelin audited** - Battle-tested contracts  
✅ **Emergency pause** - Safety mechanism  
✅ **Reentrancy guards** - Protection against attacks  

## 🚀 Quick Start

### Prerequisites

- Node.js v18+ and npm
- MetaMask or similar Web3 wallet
- MATIC tokens for gas (Mumbai testnet or Polygon mainnet)

### Installation

```bash
# Clone the repository
git clone https://github.com/imaracoin/imaracoin.git
cd imaracoin

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your configuration
# Add your PRIVATE_KEY and RPC URLs
```

### Compile Contracts

```bash
npm run compile
```

### Run Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run with gas reporting
REPORT_GAS=true npm test
```

### Deploy to Testnet

```bash
# Deploy to Mumbai testnet
npm run deploy:mumbai

# Verify contracts
npm run verify:mumbai
```

### Deploy to Mainnet

⚠️ **ONLY after thorough testing and external audits**

```bash
npm run deploy:polygon
npm run verify:polygon
```

## 📁 Project Structure

```
ImaraCoin/
├── contracts/
│   ├── ImaraCoin.sol           # Main ERC-20 token
│   ├── ImaraCoinStaking.sol    # Staking contract
│   └── governance/
│       └── ImaraGovernance.sol # DAO governance
├── scripts/
│   ├── deploy.js               # Deployment script
│   ├── verify.js               # Contract verification
│   └── distribute-tokens.js    # Token distribution
├── test/
│   ├── ImaraCoin.test.js       # Token tests
│   └── ImaraCoinStaking.test.js# Staking tests
├── docs/
│   ├── WHITEPAPER.md           # Project whitepaper
│   ├── TOKENOMICS.md           # Detailed tokenomics
│   └── SECURITY.md             # Security considerations
└── README.md
```

## 🧪 Testing

All contracts have comprehensive test coverage:

- Unit tests for all functions
- Integration tests for contract interactions
- Edge case and attack vector testing
- Gas optimization validation

```bash
# Run specific test file
npx hardhat test test/ImaraCoin.test.js

# Run with detailed output
npx hardhat test --verbose
```

## 🔐 Security Audits

**Status**: 🔴 Not yet audited (testnet phase)

**Planned audits**:
- [ ] CertiK (Q2 2026)
- [ ] Quantstamp (Q2 2026)
- [ ] Bug bounty program on Immunefi ($100K pool)

## 📱 Use Cases

### 1. Remittances
Send money across borders with minimal fees:
- **Traditional**: $15 fee on $200 (7.5%)
- **ImaraCoin**: $0.01 fee on $200 (0.005%)

### 2. Savings & Staking
Earn passive income by staking:
- 30-day lockup: 8% APY
- 90-day lockup: 12% APY
- 180-day lockup: 18% APY
- 365-day lockup: 25% APY

### 3. Merchant Payments
Accept payments with lower fees:
- **Credit cards**: 2.5-3.5% fees
- **ImaraCoin**: 0.5% fees

## 🗺️ Roadmap

### Phase 1: Foundation (Q1-Q2 2026) ✅ Current
- Smart contract development
- Security audits
- Testnet deployment
- Community building

### Phase 2: Launch (Q3-Q4 2026)
- Mainnet deployment
- DEX listing (QuickSwap, Uniswap)
- Staking contract launch
- Mobile app release

### Phase 3: Adoption (Q1-Q2 2027)
- CEX listings (KuCoin, Bybit)
- Remittance corridors (US→Nigeria, UK→Kenya)
- Merchant integration SDK
- DAO governance transition

### Phase 4: Scale (Q3-Q4 2027)
- Tier 1 CEX listings (Binance, Coinbase)
- 10+ African countries
- Enterprise partnerships
- 1M+ users

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Development Workflow

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see [LICENSE](LICENSE) file.

## ⚠️ Disclaimer

ImaraCoin (IMC) is a utility token designed for payments and savings. It is **not an investment contract or security**. Cryptocurrency prices are volatile and may result in loss. Staking APY is variable and not guaranteed. **Do your own research**. Not available to residents of restricted jurisdictions.

## 📞 Contact & Community

- **Website**: https://imaracoin.io (coming soon)
- **Twitter**: @ImaraCoin
- **Discord**: https://discord.gg/imaracoin
- **Telegram**: https://t.me/imaracoin
- **Email**: team@imaracoin.io

## 🙏 Acknowledgments

Built with:
- [OpenZeppelin Contracts](https://openzeppelin.com/contracts/)
- [Hardhat](https://hardhat.org/)
- [Polygon](https://polygon.technology/)

---

**Built with integrity. Focused on utility. Committed to transparency.**
