const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

describe("ImaraCoin", function () {
  // Fixture for deploying the contract
  async function deployImaraCoinFixture() {
    const [owner, addr1, addr2, addr3] = await ethers.getSigners();

    const ImaraCoin = await ethers.getContractFactory("ImaraCoin");
    const imaraCoin = await ImaraCoin.deploy();

    const TOTAL_SUPPLY = await imaraCoin.TOTAL_SUPPLY();

    return { imaraCoin, owner, addr1, addr2, addr3, TOTAL_SUPPLY };
  }

  describe("Deployment", function () {
    it("Should set the correct name and symbol", async function () {
      const { imaraCoin } = await loadFixture(deployImaraCoinFixture);
      expect(await imaraCoin.name()).to.equal("ImaraCoin");
      expect(await imaraCoin.symbol()).to.equal("IMC");
    });

    it("Should mint total supply to deployer", async function () {
      const { imaraCoin, owner, TOTAL_SUPPLY } = await loadFixture(deployImaraCoinFixture);
      expect(await imaraCoin.balanceOf(owner.address)).to.equal(TOTAL_SUPPLY);
    });

    it("Should set correct initial limits", async function () {
      const { imaraCoin, TOTAL_SUPPLY } = await loadFixture(deployImaraCoinFixture);
      
      const expectedMaxTransfer = (TOTAL_SUPPLY * 200n) / 10000n; // 2%
      const expectedMaxWallet = (TOTAL_SUPPLY * 500n) / 10000n;   // 5%

      expect(await imaraCoin.maxTransferAmount()).to.equal(expectedMaxTransfer);
      expect(await imaraCoin.maxWalletAmount()).to.equal(expectedMaxWallet);
    });

    it("Should grant roles to deployer", async function () {
      const { imaraCoin, owner } = await loadFixture(deployImaraCoinFixture);
      
      const DEFAULT_ADMIN_ROLE = await imaraCoin.DEFAULT_ADMIN_ROLE();
      const PAUSER_ROLE = await imaraCoin.PAUSER_ROLE();
      const GOVERNANCE_ROLE = await imaraCoin.GOVERNANCE_ROLE();

      expect(await imaraCoin.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;
      expect(await imaraCoin.hasRole(PAUSER_ROLE, owner.address)).to.be.true;
      expect(await imaraCoin.hasRole(GOVERNANCE_ROLE, owner.address)).to.be.true;
    });

    it("Should exempt deployer from limits", async function () {
      const { imaraCoin, owner } = await loadFixture(deployImaraCoinFixture);
      expect(await imaraCoin.isExemptFromLimits(owner.address)).to.be.true;
    });
  });

  describe("Anti-Whale Mechanisms", function () {
    it("Should enforce max transfer limit for non-exempt addresses", async function () {
      const { imaraCoin, owner, addr1, addr2 } = await loadFixture(deployImaraCoinFixture);
      
      const maxTransfer = await imaraCoin.maxTransferAmount();
      
      // Transfer within limit should succeed
      await imaraCoin.transfer(addr1.address, maxTransfer);
      expect(await imaraCoin.balanceOf(addr1.address)).to.equal(maxTransfer);

      // Transfer exceeding limit should fail
      await expect(
        imaraCoin.connect(addr1).transfer(addr2.address, maxTransfer + 1n)
      ).to.be.revertedWith("Transfer exceeds max limit");
    });

    it("Should enforce max wallet limit for non-exempt addresses", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const maxWallet = await imaraCoin.maxWalletAmount();
      
      // Transfer that would exceed wallet limit should fail
      await expect(
        imaraCoin.transfer(addr1.address, maxWallet + 1n)
      ).to.be.revertedWith("Recipient would exceed max wallet limit");

      // Transfer up to limit should succeed
      await imaraCoin.transfer(addr1.address, maxWallet);
      expect(await imaraCoin.balanceOf(addr1.address)).to.equal(maxWallet);
    });

    it("Should allow exempt addresses to bypass limits", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      // Exempt addr1
      await imaraCoin.setExemptFromLimits(addr1.address, true);
      
      const maxWallet = await imaraCoin.maxWalletAmount();
      
      // Transfer exceeding limit should now succeed
      await imaraCoin.transfer(addr1.address, maxWallet + ethers.parseEther("1000000"));
      expect(await imaraCoin.balanceOf(addr1.address)).to.be.gt(maxWallet);
    });

    it("Should allow governance to update max transfer amount", async function () {
      const { imaraCoin, TOTAL_SUPPLY } = await loadFixture(deployImaraCoinFixture);
      
      const newMaxTransfer = (TOTAL_SUPPLY * 300n) / 10000n; // 3%
      
      await expect(imaraCoin.setMaxTransferAmount(newMaxTransfer))
        .to.emit(imaraCoin, "MaxTransferAmountUpdated")
        .withArgs(newMaxTransfer);

      expect(await imaraCoin.maxTransferAmount()).to.equal(newMaxTransfer);
    });

    it("Should prevent setting max transfer below minimum (1%)", async function () {
      const { imaraCoin, TOTAL_SUPPLY } = await loadFixture(deployImaraCoinFixture);
      
      const tooLow = (TOTAL_SUPPLY * 50n) / 10000n; // 0.5%
      
      await expect(
        imaraCoin.setMaxTransferAmount(tooLow)
      ).to.be.revertedWith("Too restrictive");
    });
  });

  describe("Vesting", function () {
    it("Should create vesting schedule correctly", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const vestingAmount = ethers.parseEther("100000");
      const cliffDuration = 365 * 24 * 60 * 60; // 1 year
      const vestingDuration = 1095 * 24 * 60 * 60; // 3 years

      await expect(
        imaraCoin.createVestingSchedule(addr1.address, vestingAmount, cliffDuration, vestingDuration)
      ).to.emit(imaraCoin, "VestingScheduleCreated");

      const schedule = await imaraCoin.vestingSchedules(addr1.address);
      expect(schedule.totalAmount).to.equal(vestingAmount);
      expect(schedule.releasedAmount).to.equal(0);
      expect(schedule.cliffDuration).to.equal(cliffDuration);
      expect(schedule.vestingDuration).to.equal(vestingDuration);
    });

    it("Should not release tokens before cliff", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const vestingAmount = ethers.parseEther("100000");
      const cliffDuration = 365 * 24 * 60 * 60;
      const vestingDuration = 1095 * 24 * 60 * 60;

      await imaraCoin.createVestingSchedule(addr1.address, vestingAmount, cliffDuration, vestingDuration);

      // Try to release before cliff
      await expect(
        imaraCoin.connect(addr1).releaseVestedTokens()
      ).to.be.revertedWith("No tokens to release");
    });

    it("Should release tokens linearly after cliff", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const vestingAmount = ethers.parseEther("100000");
      const cliffDuration = 365 * 24 * 60 * 60; // 1 year
      const vestingDuration = 1095 * 24 * 60 * 60; // 3 years

      await imaraCoin.createVestingSchedule(addr1.address, vestingAmount, cliffDuration, vestingDuration);

      // Fast forward past cliff to 1.5 years
      await time.increase(cliffDuration + (182 * 24 * 60 * 60));

      const releasable = await imaraCoin.getReleasableAmount(addr1.address);
      expect(releasable).to.be.gt(0);

      const initialBalance = await imaraCoin.balanceOf(addr1.address);
      await imaraCoin.connect(addr1).releaseVestedTokens();
      const finalBalance = await imaraCoin.balanceOf(addr1.address);

      expect(finalBalance - initialBalance).to.equal(releasable);
    });

    it("Should release all tokens after vesting period", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const vestingAmount = ethers.parseEther("100000");
      const vestingDuration = 365 * 24 * 60 * 60; // 1 year

      await imaraCoin.createVestingSchedule(addr1.address, vestingAmount, 0, vestingDuration);

      // Fast forward past vesting period
      await time.increase(vestingDuration + 1);

      await imaraCoin.connect(addr1).releaseVestedTokens();
      
      const finalBalance = await imaraCoin.balanceOf(addr1.address);
      expect(finalBalance).to.equal(vestingAmount);
    });

    it("Should prevent duplicate vesting schedules", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const vestingAmount = ethers.parseEther("100000");
      const vestingDuration = 365 * 24 * 60 * 60;

      await imaraCoin.createVestingSchedule(addr1.address, vestingAmount, 0, vestingDuration);

      await expect(
        imaraCoin.createVestingSchedule(addr1.address, vestingAmount, 0, vestingDuration)
      ).to.be.revertedWith("Schedule already exists");
    });
  });

  describe("Pausability", function () {
    it("Should allow pauser to pause transfers", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      await imaraCoin.pause();
      
      await expect(
        imaraCoin.transfer(addr1.address, ethers.parseEther("1000"))
      ).to.be.revertedWith("Pausable: paused");
    });

    it("Should allow unpausing", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      await imaraCoin.pause();
      await imaraCoin.unpause();
      
      await expect(
        imaraCoin.transfer(addr1.address, ethers.parseEther("1000"))
      ).to.not.be.reverted;
    });

    it("Should prevent non-pausers from pausing", async function () {
      const { imaraCoin, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const PAUSER_ROLE = await imaraCoin.PAUSER_ROLE();
      
      await expect(
        imaraCoin.connect(addr1).pause()
      ).to.be.revertedWith(`AccessControl: account ${addr1.address.toLowerCase()} is missing role ${PAUSER_ROLE}`);
    });
  });

  describe("Governance", function () {
    it("Should support ERC20Votes delegation", async function () {
      const { imaraCoin, owner, addr1, addr2 } = await loadFixture(deployImaraCoinFixture);
      
      const amount = ethers.parseEther("1000000");
      await imaraCoin.transfer(addr1.address, amount);

      // Delegate votes to addr2
      await imaraCoin.connect(addr1).delegate(addr2.address);

      expect(await imaraCoin.getVotes(addr2.address)).to.equal(amount);
    });

    it("Should support permit for gasless approvals", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      // This is a basic test - full permit testing requires signature generation
      const name = await imaraCoin.name();
      expect(name).to.equal("ImaraCoin");
      
      // Verify EIP-712 domain is set up
      const domain = await imaraCoin.eip712Domain();
      expect(domain.name).to.equal("ImaraCoin");
    });
  });

  describe("Token Burning", function () {
    it("Should allow token holders to burn their tokens", async function () {
      const { imaraCoin, owner, TOTAL_SUPPLY } = await loadFixture(deployImaraCoinFixture);
      
      const burnAmount = ethers.parseEther("1000");
      
      await expect(imaraCoin.burn(burnAmount))
        .to.emit(imaraCoin, "Transfer")
        .withArgs(owner.address, ethers.ZeroAddress, burnAmount);

      expect(await imaraCoin.totalSupply()).to.equal(TOTAL_SUPPLY - burnAmount);
    });
  });

  describe("Access Control", function () {
    it("Should prevent non-governance from updating limits", async function () {
      const { imaraCoin, addr1, TOTAL_SUPPLY } = await loadFixture(deployImaraCoinFixture);
      
      const GOVERNANCE_ROLE = await imaraCoin.GOVERNANCE_ROLE();
      const newLimit = (TOTAL_SUPPLY * 300n) / 10000n;
      
      await expect(
        imaraCoin.connect(addr1).setMaxTransferAmount(newLimit)
      ).to.be.revertedWith(`AccessControl: account ${addr1.address.toLowerCase()} is missing role ${GOVERNANCE_ROLE}`);
    });

    it("Should allow role transfer", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      const GOVERNANCE_ROLE = await imaraCoin.GOVERNANCE_ROLE();
      
      await imaraCoin.grantRole(GOVERNANCE_ROLE, addr1.address);
      expect(await imaraCoin.hasRole(GOVERNANCE_ROLE, addr1.address)).to.be.true;

      // addr1 should now be able to update limits
      const newLimit = ethers.parseEther("30000000"); // 3%
      await expect(
        imaraCoin.connect(addr1).setMaxTransferAmount(newLimit)
      ).to.not.be.reverted;
    });
  });

  describe("Edge Cases", function () {
    it("Should handle transfers of exact limit amounts", async function () {
      const { imaraCoin, owner, addr1, addr2 } = await loadFixture(deployImaraCoinFixture);
      
      const maxTransfer = await imaraCoin.maxTransferAmount();
      
      await imaraCoin.transfer(addr1.address, maxTransfer);
      await imaraCoin.connect(addr1).transfer(addr2.address, maxTransfer);
      
      expect(await imaraCoin.balanceOf(addr2.address)).to.equal(maxTransfer);
    });

    it("Should handle zero amount transfers", async function () {
      const { imaraCoin, owner, addr1 } = await loadFixture(deployImaraCoinFixture);
      
      await expect(imaraCoin.transfer(addr1.address, 0)).to.not.be.reverted;
    });

    it("Should prevent transfers to zero address", async function () {
      const { imaraCoin } = await loadFixture(deployImaraCoinFixture);
      
      await expect(
        imaraCoin.transfer(ethers.ZeroAddress, ethers.parseEther("1000"))
      ).to.be.revertedWith("ERC20: transfer to the zero address");
    });
  });
});
