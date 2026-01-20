const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

/**
 * Token Distribution Script
 * 
 * Distributes ImaraCoin according to tokenomics:
 * - 35% Community Rewards
 * - 20% Ecosystem Development (2-year vesting)
 * - 15% Liquidity Pool
 * - 15% Team & Advisors (3-year vesting, 1-year cliff)
 * - 10% Treasury
 * - 3% Private Sale (6-month vesting)
 * - 2% Public Sale
 */

async function main() {
  const network = hre.network.name;
  console.log("📦 Starting token distribution on", network, "\n");

  // Load deployment info
  const deploymentFile = path.join(__dirname, "..", "deployments", `${network}-deployment.json`);
  
  if (!fs.existsSync(deploymentFile)) {
    console.error("❌ Deployment file not found. Please deploy first.");
    process.exit(1);
  }

  const deploymentInfo = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const imaraCoinAddress = deploymentInfo.contracts.ImaraCoin;

  const [deployer] = await hre.ethers.getSigners();
  const imaraCoin = await hre.ethers.getContractAt("ImaraCoin", imaraCoinAddress);

  const TOTAL_SUPPLY = await imaraCoin.TOTAL_SUPPLY();
  console.log("Total Supply:", hre.ethers.formatUnits(TOTAL_SUPPLY, 18), "IMC\n");

  // Define distribution addresses (UPDATE THESE BEFORE RUNNING)
  const distribution = {
    communityRewards: process.env.COMMUNITY_REWARDS_ADDRESS || "0x0000000000000000000000000000000000000001",
    ecosystemDev: process.env.ECOSYSTEM_DEV_ADDRESS || "0x0000000000000000000000000000000000000002",
    liquidityPool: process.env.LIQUIDITY_POOL_ADDRESS || "0x0000000000000000000000000000000000000003",
    team: process.env.TEAM_ADDRESS || "0x0000000000000000000000000000000000000004",
    treasury: process.env.TREASURY_ADDRESS || "0x0000000000000000000000000000000000000005",
    privateSale: process.env.PRIVATE_SALE_ADDRESS || "0x0000000000000000000000000000000000000006",
    publicSale: process.env.PUBLIC_SALE_ADDRESS || "0x0000000000000000000000000000000000000007"
  };

  // Check if addresses are set
  const hasPlaceholders = Object.values(distribution).some(addr => addr.startsWith("0x00000000000000000000000"));
  if (hasPlaceholders) {
    console.warn("⚠️  WARNING: Some distribution addresses are placeholders!");
    console.warn("⚠️  Please update .env file with actual addresses before running on mainnet.\n");
    
    if (network === "polygon") {
      console.error("❌ Cannot distribute on mainnet with placeholder addresses.");
      process.exit(1);
    }
  }

  // Calculate amounts
  const amounts = {
    communityRewards: (TOTAL_SUPPLY * 35n) / 100n,  // 35%
    ecosystemDev: (TOTAL_SUPPLY * 20n) / 100n,      // 20%
    liquidityPool: (TOTAL_SUPPLY * 15n) / 100n,     // 15%
    team: (TOTAL_SUPPLY * 15n) / 100n,              // 15%
    treasury: (TOTAL_SUPPLY * 10n) / 100n,          // 10%
    privateSale: (TOTAL_SUPPLY * 3n) / 100n,        // 3%
    publicSale: (TOTAL_SUPPLY * 2n) / 100n          // 2%
  };

  console.log("📊 Distribution Plan:");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Community Rewards:    ", hre.ethers.formatUnits(amounts.communityRewards, 18), "IMC (35%)");
  console.log("Ecosystem Dev:        ", hre.ethers.formatUnits(amounts.ecosystemDev, 18), "IMC (20%)");
  console.log("Liquidity Pool:       ", hre.ethers.formatUnits(amounts.liquidityPool, 18), "IMC (15%)");
  console.log("Team & Advisors:      ", hre.ethers.formatUnits(amounts.team, 18), "IMC (15%)");
  console.log("Treasury:             ", hre.ethers.formatUnits(amounts.treasury, 18), "IMC (10%)");
  console.log("Private Sale:         ", hre.ethers.formatUnits(amounts.privateSale, 18), "IMC (3%)");
  console.log("Public Sale:          ", hre.ethers.formatUnits(amounts.publicSale, 18), "IMC (2%)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // Exempt distribution addresses from anti-whale limits
  console.log("🔓 Exempting addresses from transfer limits...");
  
  for (const [name, address] of Object.entries(distribution)) {
    if (!address.startsWith("0x00000000000000000000000")) {
      const tx = await imaraCoin.setExemptFromLimits(address, true);
      await tx.wait();
      console.log(`✅ Exempted ${name}: ${address}`);
    }
  }

  console.log("\n💸 Starting token transfers...\n");

  // Transfer to non-vested allocations
  const immediateTransfers = [
    { name: "Community Rewards", address: distribution.communityRewards, amount: amounts.communityRewards },
    { name: "Liquidity Pool", address: distribution.liquidityPool, amount: amounts.liquidityPool },
    { name: "Treasury", address: distribution.treasury, amount: amounts.treasury },
    { name: "Public Sale", address: distribution.publicSale, amount: amounts.publicSale }
  ];

  for (const transfer of immediateTransfers) {
    if (!transfer.address.startsWith("0x00000000000000000000000")) {
      console.log(`Transferring ${hre.ethers.formatUnits(transfer.amount, 18)} IMC to ${transfer.name}...`);
      const tx = await imaraCoin.transfer(transfer.address, transfer.amount);
      await tx.wait();
      console.log(`✅ ${transfer.name} funded\n`);
    }
  }

  // Create vesting schedules
  console.log("📅 Creating vesting schedules...\n");

  // Ecosystem Development: 2-year linear vesting
  if (!distribution.ecosystemDev.startsWith("0x00000000000000000000000")) {
    console.log("Creating vesting for Ecosystem Development (2-year linear)...");
    const tx1 = await imaraCoin.createVestingSchedule(
      distribution.ecosystemDev,
      amounts.ecosystemDev,
      0, // No cliff
      730 * 24 * 60 * 60 // 2 years in seconds
    );
    await tx1.wait();
    console.log("✅ Ecosystem Development vesting created\n");
  }

  // Team & Advisors: 3-year vesting with 1-year cliff
  if (!distribution.team.startsWith("0x00000000000000000000000")) {
    console.log("Creating vesting for Team & Advisors (3-year, 1-year cliff)...");
    const tx2 = await imaraCoin.createVestingSchedule(
      distribution.team,
      amounts.team,
      365 * 24 * 60 * 60, // 1-year cliff
      1095 * 24 * 60 * 60 // 3 years total
    );
    await tx2.wait();
    console.log("✅ Team & Advisors vesting created\n");
  }

  // Private Sale: 6-month linear vesting
  if (!distribution.privateSale.startsWith("0x00000000000000000000000")) {
    console.log("Creating vesting for Private Sale (6-month linear)...");
    const tx3 = await imaraCoin.createVestingSchedule(
      distribution.privateSale,
      amounts.privateSale,
      0, // No cliff
      180 * 24 * 60 * 60 // 6 months
    );
    await tx3.wait();
    console.log("✅ Private Sale vesting created\n");
  }

  // Verify distribution
  console.log("🔍 Verifying distribution...\n");
  
  let totalDistributed = 0n;
  for (const [name, address] of Object.entries(distribution)) {
    if (!address.startsWith("0x00000000000000000000000")) {
      const balance = await imaraCoin.balanceOf(address);
      console.log(`${name}: ${hre.ethers.formatUnits(balance, 18)} IMC`);
      totalDistributed += balance;
    }
  }

  const contractBalance = await imaraCoin.balanceOf(imaraCoinAddress);
  console.log(`\nContract (vested tokens): ${hre.ethers.formatUnits(contractBalance, 18)} IMC`);
  totalDistributed += contractBalance;

  const deployerBalance = await imaraCoin.balanceOf(deployer.address);
  console.log(`Deployer (remaining): ${hre.ethers.formatUnits(deployerBalance, 18)} IMC`);
  totalDistributed += deployerBalance;

  console.log(`\nTotal accounted for: ${hre.ethers.formatUnits(totalDistributed, 18)} IMC`);
  console.log(`Expected: ${hre.ethers.formatUnits(TOTAL_SUPPLY, 18)} IMC`);

  if (totalDistributed === TOTAL_SUPPLY) {
    console.log("\n✅ Distribution verified successfully!\n");
  } else {
    console.warn("\n⚠️  Warning: Total distributed doesn't match total supply!\n");
  }

  console.log("🎉 Distribution complete!");
  
  console.log("\n📋 Next steps:");
  console.log("1. Lock liquidity pool tokens for 2 years (use Unicrypt or Team.Finance)");
  console.log("2. Transfer PAUSER_ROLE and GOVERNANCE_ROLE to multisig");
  console.log("3. Fund staking contract reward pool from Community Rewards allocation");
  console.log("4. Announce token contract address and distribution details");
  console.log("5. Submit for audit by CertiK and Quantstamp\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Distribution failed:", error);
    process.exit(1);
  });
