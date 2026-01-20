const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const network = hre.network.name;
  
  console.log(`🔍 Verifying contracts on ${network}...\n`);

  // Load deployment info
  const deploymentFile = path.join(__dirname, "..", "deployments", `${network}-deployment.json`);
  
  if (!fs.existsSync(deploymentFile)) {
    console.error("❌ Deployment file not found. Please deploy first.");
    process.exit(1);
  }

  const deploymentInfo = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const { ImaraCoin, ImaraCoinStaking } = deploymentInfo.contracts;

  try {
    // Verify ImaraCoin
    console.log("📝 Verifying ImaraCoin...");
    await hre.run("verify:verify", {
      address: ImaraCoin,
      constructorArguments: []
    });
    console.log("✅ ImaraCoin verified!\n");

    // Verify ImaraCoinStaking
    console.log("📝 Verifying ImaraCoinStaking...");
    await hre.run("verify:verify", {
      address: ImaraCoinStaking,
      constructorArguments: [ImaraCoin]
    });
    console.log("✅ ImaraCoinStaking verified!\n");

    console.log("🎉 All contracts verified successfully!");
    console.log(`\n📊 View on PolygonScan:`);
    
    const explorerUrl = network === "polygon" 
      ? "https://polygonscan.com" 
      : "https://mumbai.polygonscan.com";
    
    console.log(`   ImaraCoin: ${explorerUrl}/address/${ImaraCoin}`);
    console.log(`   Staking: ${explorerUrl}/address/${ImaraCoinStaking}\n`);

  } catch (error) {
    if (error.message.includes("already verified")) {
      console.log("ℹ️  Contracts already verified");
    } else {
      console.error("❌ Verification failed:", error.message);
      process.exit(1);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
