const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

describe("ImaraCoinStaking", function () {
  async function deployStakingFixture() {
    const [owner, addr1, addr2, addr3] = await ethers.getSigners();

    // Deploy ImaraCoin first
    const ImaraCoin = await ethers.getContractFactory("ImaraCoin");
    const imaraCoin = await ImaraCoin.deploy();

    // Deploy Staking contract
    const ImaraCoinStaking = await ethers.getContractFactory("ImaraCoinStaking");
    const staking = await ImaraCoinStaking.deploy(await imaraCoin.getAddress());

    // Fund reward pool
    const rewardAmount = ethers.parseEther("10000000"); // 10M IMC
    await imaraCoin.transfer(owner.address, rewardAmount);
    await imaraCoin.approve(await staking.getAddress(), rewardAmount);
    await staking.fundRewardPool(rewardAmount);

    // Give tokens to test addresses
    const testAmount = ethers.parseEther("1000000"); // 1M IMC each
    await imaraCoin.transfer(addr1.address, testAmount);
    await imaraCoin.transfer(addr2.address, testAmount);

    return { imaraCoin, staking, owner, addr1, addr2, addr3 };
  }

  describe("Deployment", function () {
    it("Should set the correct token address", async function () {
      const { imaraCoin, staking } = await loadFixture(deployStakingFixture);
      expect(await staking.imaraCoin()).to.equal(await imaraCoin.getAddress());
    });

    it("Should initialize 4 staking tiers", async function () {
      const { staking } = await loadFixture(deployStakingFixture);
      expect(await staking.tierCount()).to.equal(4);
    });

    it("Should set correct tier parameters", async function () {
      const { staking } = await loadFixture(deployStakingFixture);
      
      const tier0 = await staking.stakingTiers(0);
      expect(tier0.lockupPeriod).to.equal(30 * 24 * 60 * 60); // 30 days
      expect(tier0.apy).to.equal(800); // 8%
      expect(tier0.active).to.be.true;

      const tier3 = await staking.stakingTiers(3);
      expect(tier3.lockupPeriod).to.equal(365 * 24 * 60 * 60); // 365 days
      expect(tier3.apy).to.equal(2500); // 25%
      expect(tier3.active).to.be.true;
    });
  });

  describe("Staking", function () {
    it("Should allow users to stake tokens", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("10000");
      const tierId = 0;

      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      
      await expect(staking.connect(addr1).stake(stakeAmount, tierId))
        .to.emit(staking, "Staked")
        .withArgs(addr1.address, stakeAmount, tierId, 0);

      expect(await staking.totalStaked()).to.equal(stakeAmount);
      expect(await staking.getUserStakeCount(addr1.address)).to.equal(1);
    });

    it("Should prevent staking zero amount", async function () {
      const { staking, addr1 } = await loadFixture(deployStakingFixture);
      
      await expect(
        staking.connect(addr1).stake(0, 0)
      ).to.be.revertedWith("Cannot stake 0");
    });

    it("Should prevent staking with invalid tier", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      
      await expect(
        staking.connect(addr1).stake(stakeAmount, 999)
      ).to.be.revertedWith("Invalid tier");
    });

    it("Should allow multiple stakes per user", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount * 3n);

      await staking.connect(addr1).stake(stakeAmount, 0);
      await staking.connect(addr1).stake(stakeAmount, 1);
      await staking.connect(addr1).stake(stakeAmount, 2);

      expect(await staking.getUserStakeCount(addr1.address)).to.equal(3);
      expect(await staking.totalStaked()).to.equal(stakeAmount * 3n);
    });
  });

  describe("Rewards Calculation", function () {
    it("Should calculate rewards correctly for 30-day tier (8% APY)", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0);

      // Fast forward 30 days
      await time.increase(30 * 24 * 60 * 60);

      const rewards = await staking.calculateRewards(addr1.address, 0);
      
      // Expected: 100000 * 0.08 * (30/365) ≈ 657.53 IMC
      const expected = ethers.parseEther("657.534246575342465753");
      expect(rewards).to.be.closeTo(expected, ethers.parseEther("1"));
    });

    it("Should calculate rewards correctly for full year at 25% APY", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 3); // 365-day tier, 25% APY

      // Fast forward 365 days
      await time.increase(365 * 24 * 60 * 60);

      const rewards = await staking.calculateRewards(addr1.address, 0);
      
      // Expected: 100000 * 0.25 = 25000 IMC
      expect(rewards).to.be.closeTo(ethers.parseEther("25000"), ethers.parseEther("10"));
    });

    it("Should return zero rewards immediately after staking", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0);

      const rewards = await staking.calculateRewards(addr1.address, 0);
      expect(rewards).to.equal(0);
    });
  });

  describe("Claiming Rewards", function () {
    it("Should allow claiming rewards without unstaking", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0);

      // Fast forward 30 days
      await time.increase(30 * 24 * 60 * 60);

      const initialBalance = await imaraCoin.balanceOf(addr1.address);
      const expectedRewards = await staking.calculateRewards(addr1.address, 0);

      await expect(staking.connect(addr1).claimRewards(0))
        .to.emit(staking, "RewardsClaimed");

      const finalBalance = await imaraCoin.balanceOf(addr1.address);
      expect(finalBalance - initialBalance).to.equal(expectedRewards);

      // Stake should still exist
      expect(await staking.getUserStakeCount(addr1.address)).to.equal(1);
    });

    it("Should prevent claiming zero rewards", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0);

      await expect(
        staking.connect(addr1).claimRewards(0)
      ).to.be.revertedWith("No rewards to claim");
    });

    it("Should track claimed rewards correctly", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0);

      // Claim rewards twice
      await time.increase(15 * 24 * 60 * 60); // 15 days
      const firstRewards = await staking.calculateRewards(addr1.address, 0);
      await staking.connect(addr1).claimRewards(0);

      await time.increase(15 * 24 * 60 * 60); // Another 15 days
      const secondRewards = await staking.calculateRewards(addr1.address, 0);
      await staking.connect(addr1).claimRewards(0);

      // Second claim should have different amount
      expect(secondRewards).to.be.closeTo(firstRewards, ethers.parseEther("10"));
    });
  });

  describe("Unstaking", function () {
    it("Should allow unstaking after lockup period", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      const initialBalance = await imaraCoin.balanceOf(addr1.address);

      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0); // 30-day lockup

      // Fast forward 31 days
      await time.increase(31 * 24 * 60 * 60);

      await expect(staking.connect(addr1).unstake(0))
        .to.emit(staking, "Unstaked")
        .withArgs(addr1.address, stakeAmount, 0, false);

      const finalBalance = await imaraCoin.balanceOf(addr1.address);
      expect(finalBalance).to.be.gt(initialBalance); // Should have principal + rewards
      expect(await staking.getUserStakeCount(addr1.address)).to.equal(0);
    });

    it("Should apply penalty for early withdrawal", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      const initialBalance = await imaraCoin.balanceOf(addr1.address);

      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 0); // 30-day lockup

      // Withdraw after only 10 days (early)
      await time.increase(10 * 24 * 60 * 60);

      await expect(staking.connect(addr1).unstake(0))
        .to.emit(staking, "Unstaked")
        .withArgs(addr1.address, stakeAmount, 0, true); // true = early withdrawal

      const finalBalance = await imaraCoin.balanceOf(addr1.address);
      const penalty = (stakeAmount * 500n) / 10000n; // 5% penalty
      
      // Should get back principal minus penalty (plus small rewards)
      expect(finalBalance).to.be.lt(initialBalance);
      expect(finalBalance).to.be.closeTo(initialBalance - penalty, ethers.parseEther("100"));
    });

    it("Should return full amount with rewards after full lockup", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("100000");
      const initialBalance = await imaraCoin.balanceOf(addr1.address);

      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      await staking.connect(addr1).stake(stakeAmount, 3); // 365-day lockup, 25% APY

      // Fast forward full year
      await time.increase(365 * 24 * 60 * 60);

      await staking.connect(addr1).unstake(0);

      const finalBalance = await imaraCoin.balanceOf(addr1.address);
      const expectedRewards = (stakeAmount * 2500n) / 10000n; // 25% APY
      
      expect(finalBalance).to.be.closeTo(
        initialBalance + expectedRewards,
        ethers.parseEther("100")
      );
    });
  });

  describe("Admin Functions", function () {
    it("Should allow owner to update tier APY", async function () {
      const { staking, owner } = await loadFixture(deployStakingFixture);
      
      await expect(staking.updateTier(0, 1000, true))
        .to.emit(staking, "TierUpdated")
        .withArgs(0, 1000, true);

      const tier = await staking.stakingTiers(0);
      expect(tier.apy).to.equal(1000);
    });

    it("Should allow owner to deactivate tier", async function () {
      const { staking, owner } = await loadFixture(deployStakingFixture);
      
      await staking.updateTier(0, 800, false);

      const tier = await staking.stakingTiers(0);
      expect(tier.active).to.be.false;
    });

    it("Should prevent non-owners from updating tiers", async function () {
      const { staking, addr1 } = await loadFixture(deployStakingFixture);
      
      await expect(
        staking.connect(addr1).updateTier(0, 1000, true)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should allow owner to update early withdrawal penalty", async function () {
      const { staking } = await loadFixture(deployStakingFixture);
      
      await staking.setEarlyWithdrawalPenalty(1000); // 10%
      expect(await staking.earlyWithdrawalPenalty()).to.equal(1000);
    });

    it("Should prevent setting penalty above maximum (20%)", async function () {
      const { staking } = await loadFixture(deployStakingFixture);
      
      await expect(
        staking.setEarlyWithdrawalPenalty(2100) // 21%
      ).to.be.revertedWith("Penalty too high");
    });
  });

  describe("Reward Pool Management", function () {
    it("Should allow funding the reward pool", async function () {
      const { imaraCoin, staking, owner } = await loadFixture(deployStakingFixture);
      
      const fundAmount = ethers.parseEther("1000000");
      await imaraCoin.approve(await staking.getAddress(), fundAmount);
      
      await expect(staking.fundRewardPool(fundAmount))
        .to.emit(staking, "RewardPoolFunded")
        .withArgs(fundAmount);
    });

    it("Should handle insufficient reward pool gracefully", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      // Deploy new staking contract with no reward pool
      const ImaraCoinStaking = await ethers.getContractFactory("ImaraCoinStaking");
      const emptyStaking = await ImaraCoinStaking.deploy(await imaraCoin.getAddress());

      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await emptyStaking.getAddress(), stakeAmount);
      await emptyStaking.connect(addr1).stake(stakeAmount, 0);

      await time.increase(30 * 24 * 60 * 60);

      // Should fail to claim with empty pool
      await expect(
        emptyStaking.connect(addr1).claimRewards(0)
      ).to.be.revertedWith("Insufficient reward pool");
    });
  });

  describe("Pausability", function () {
    it("Should allow owner to pause staking", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      await staking.pause();

      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      
      await expect(
        staking.connect(addr1).stake(stakeAmount, 0)
      ).to.be.revertedWith("Pausable: paused");
    });

    it("Should allow unpausing", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      await staking.pause();
      await staking.unpause();

      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount);
      
      await expect(
        staking.connect(addr1).stake(stakeAmount, 0)
      ).to.not.be.reverted;
    });
  });

  describe("View Functions", function () {
    it("Should correctly calculate total staked for user", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const amount1 = ethers.parseEther("10000");
      const amount2 = ethers.parseEther("20000");
      const amount3 = ethers.parseEther("30000");

      await imaraCoin.connect(addr1).approve(await staking.getAddress(), amount1 + amount2 + amount3);
      
      await staking.connect(addr1).stake(amount1, 0);
      await staking.connect(addr1).stake(amount2, 1);
      await staking.connect(addr1).stake(amount3, 2);

      const totalStaked = await staking.getUserTotalStaked(addr1.address);
      expect(totalStaked).to.equal(amount1 + amount2 + amount3);
    });

    it("Should correctly calculate total rewards for user", async function () {
      const { imaraCoin, staking, addr1 } = await loadFixture(deployStakingFixture);
      
      const stakeAmount = ethers.parseEther("10000");
      await imaraCoin.connect(addr1).approve(await staking.getAddress(), stakeAmount * 2n);
      
      await staking.connect(addr1).stake(stakeAmount, 0);
      await staking.connect(addr1).stake(stakeAmount, 1);

      await time.increase(30 * 24 * 60 * 60);

      const totalRewards = await staking.getUserTotalRewards(addr1.address);
      expect(totalRewards).to.be.gt(0);
    });
  });
});
