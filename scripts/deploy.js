const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("🚀 Starting ImaraCoin deployment...\n");

  const [deployer] = await hre.ethers.getSigners();
  const network = hre.network.name;

  console.log("📍 Network:", network);
  console.log("👤 Deployer:", deployer.address);
  console.log("💰 Balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "MATIC\n");

  // Deploy ImaraCoin
  console.log("📝 Deploying ImaraCoin...");
  const ImaraCoin = await hre.ethers.getContractFactory("ImaraCoin");
  const imaraCoin = await ImaraCoin.deploy();
  await imaraCoin.waitForDeployment();
  const imaraCoinAddress = await imaraCoin.getAddress();

  console.log("✅ ImaraCoin deployed to:", imaraCoinAddress);

  // Deploy ImaraCoinStaking
  console.log("\n📝 Deploying ImaraCoinStaking...");
  const ImaraCoinStaking = await hre.ethers.getContractFactory("ImaraCoinStaking");
  const stakingContract = await ImaraCoinStaking.deploy(imaraCoinAddress);
  await stakingContract.waitForDeployment();
  const stakingAddress = await stakingContract.getAddress();

  console.log("✅ ImaraCoinStaking deployed to:", stakingAddress);

  // Get deployment info
  const totalSupply = await imaraCoin.TOTAL_SUPPLY();
  const balance = await imaraCoin.balanceOf(deployer.address);

  console.log("\n📊 Deployment Summary:");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Token Name:", await imaraCoin.name());
  console.log("Token Symbol:", await imaraCoin.symbol());
  console.log("Total Supply:", hre.ethers.formatUnits(totalSupply, 18), "IMC");
  console.log("Deployer Balance:", hre.ethers.formatUnits(balance, 18), "IMC");
  console.log("Max Transfer Amount:", hre.ethers.formatUnits(await imaraCoin.maxTransferAmount(), 18), "IMC (2%)");
  console.log("Max Wallet Amount:", hre.ethers.formatUnits(await imaraCoin.maxWalletAmount(), 18), "IMC (5%)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // Save deployment addresses
  const deploymentInfo = {
    network: network,
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      ImaraCoin: imaraCoinAddress,
      ImaraCoinStaking: stakingAddress
    },
    tokenomics: {
      totalSupply: hre.ethers.formatUnits(totalSupply, 18),
      maxTransferAmount: hre.ethers.formatUnits(await imaraCoin.maxTransferAmount(), 18),
      maxWalletAmount: hre.ethers.formatUnits(await imaraCoin.maxWalletAmount(), 18)
    }
  };

  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir);
  }

  const deploymentFile = path.join(deploymentsDir, `${network}-deployment.json`);
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));

  console.log("💾 Deployment info saved to:", deploymentFile);

  // Wait for block confirmations before verification
  if (network !== "hardhat" && network !== "localhost") {
    console.log("\n⏳ Waiting for 5 block confirmations...");
    await imaraCoin.deploymentTransaction().wait(5);
    
    console.log("\n📋 Next steps:");
    console.log("1. Verify contracts on PolygonScan:");
    console.log(`   npx hardhat verify --network ${network} ${imaraCoinAddress}`);
    console.log(`   npx hardhat verify --network ${network} ${stakingAddress} ${imaraCoinAddress}`);
    console.log("\n2. Distribute tokens according to tokenomics");
    console.log("3. Fund staking contract reward pool");
    console.log("4. Set up governance multisig");
    console.log("5. Transfer admin roles to multisig\n");
  }

  console.log("✨ Deployment complete!\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });
