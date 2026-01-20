// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/**
 * @title ImaraCoin (IMC)
 * @notice A cryptocurrency designed for financial inclusion, payments, and long-term value
 * @dev Implements ERC20 with governance, vesting, and anti-whale mechanisms
 * 
 * Key Features:
 * - Fixed supply (no minting after deployment)
 * - Governance via token voting (ERC20Votes)
 * - Anti-whale transfer limits
 * - Vesting schedules for team/advisors
 * - Emergency pause capability
 * - Gasless approvals (ERC20Permit)
 */
contract ImaraCoin is 
    ERC20, 
    ERC20Burnable, 
    ERC20Permit, 
    ERC20Votes,
    AccessControl, 
    Pausable,
    ReentrancyGuard 
{
    // Roles
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant GOVERNANCE_ROLE = keccak256("GOVERNANCE_ROLE");

    // Anti-whale mechanism: Max 2% of supply per transaction
    uint256 public maxTransferAmount;
    
    // Anti-whale mechanism: Max 5% of supply per wallet
    uint256 public maxWalletAmount;
    
    // Addresses exempt from transfer limits (DEX, vesting contracts, etc.)
    mapping(address => bool) public isExemptFromLimits;

    // Vesting tracking
    struct VestingSchedule {
        uint256 totalAmount;
        uint256 releasedAmount;
        uint256 startTime;
        uint256 cliffDuration;
        uint256 vestingDuration;
    }
    mapping(address => VestingSchedule) public vestingSchedules;

    // Events
    event VestingScheduleCreated(
        address indexed beneficiary,
        uint256 amount,
        uint256 startTime,
        uint256 cliffDuration,
        uint256 vestingDuration
    );
    event TokensReleased(address indexed beneficiary, uint256 amount);
    event MaxTransferAmountUpdated(uint256 newAmount);
    event MaxWalletAmountUpdated(uint256 newAmount);
    event ExemptionUpdated(address indexed account, bool exempt);

    // Constants
    uint256 public constant TOTAL_SUPPLY = 1_000_000_000 * 10**18; // 1 billion tokens
    uint256 private constant PERCENT_DENOMINATOR = 10000; // For precise percentages

    /**
     * @notice Constructor - Mints entire supply to deployer for controlled distribution
     * @dev Supply is FIXED. No additional minting possible.
     */
    constructor() 
        ERC20("ImaraCoin", "IMC") 
        ERC20Permit("ImaraCoin")
    {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(PAUSER_ROLE, msg.sender);
        _grantRole(GOVERNANCE_ROLE, msg.sender);

        // Anti-whale limits
        maxTransferAmount = (TOTAL_SUPPLY * 200) / PERCENT_DENOMINATOR; // 2%
        maxWalletAmount = (TOTAL_SUPPLY * 500) / PERCENT_DENOMINATOR;   // 5%

        // Mint entire supply (ONLY time tokens are created)
        _mint(msg.sender, TOTAL_SUPPLY);

        // Deployer exempt from limits for initial distribution
        isExemptFromLimits[msg.sender] = true;
    }

    /**
     * @notice Creates a vesting schedule for team/advisors
     * @param beneficiary Address receiving vested tokens
     * @param amount Total tokens to vest
     * @param cliffDuration Time before any tokens unlock (seconds)
     * @param vestingDuration Total vesting period (seconds)
     */
    function createVestingSchedule(
        address beneficiary,
        uint256 amount,
        uint256 cliffDuration,
        uint256 vestingDuration
    ) external onlyRole(GOVERNANCE_ROLE) {
        require(beneficiary != address(0), "Invalid beneficiary");
        require(amount > 0, "Amount must be > 0");
        require(vestingSchedules[beneficiary].totalAmount == 0, "Schedule already exists");
        require(vestingDuration > cliffDuration, "Invalid duration");

        // Transfer tokens to this contract for vesting
        _transfer(msg.sender, address(this), amount);

        vestingSchedules[beneficiary] = VestingSchedule({
            totalAmount: amount,
            releasedAmount: 0,
            startTime: block.timestamp,
            cliffDuration: cliffDuration,
            vestingDuration: vestingDuration
        });

        emit VestingScheduleCreated(
            beneficiary,
            amount,
            block.timestamp,
            cliffDuration,
            vestingDuration
        );
    }

    /**
     * @notice Releases vested tokens to beneficiary
     */
    function releaseVestedTokens() external nonReentrant {
        VestingSchedule storage schedule = vestingSchedules[msg.sender];
        require(schedule.totalAmount > 0, "No vesting schedule");

        uint256 releasable = _computeReleasableAmount(schedule);
        require(releasable > 0, "No tokens to release");

        schedule.releasedAmount += releasable;
        _transfer(address(this), msg.sender, releasable);

        emit TokensReleased(msg.sender, releasable);
    }

    /**
     * @notice Calculates releasable vested tokens
     */
    function _computeReleasableAmount(VestingSchedule memory schedule) 
        private 
        view 
        returns (uint256) 
    {
        if (block.timestamp < schedule.startTime + schedule.cliffDuration) {
            return 0;
        }

        if (block.timestamp >= schedule.startTime + schedule.vestingDuration) {
            return schedule.totalAmount - schedule.releasedAmount;
        }

        uint256 timeVested = block.timestamp - schedule.startTime;
        uint256 vestedAmount = (schedule.totalAmount * timeVested) / schedule.vestingDuration;
        
        return vestedAmount - schedule.releasedAmount;
    }

    /**
     * @notice View function to check releasable tokens
     */
    function getReleasableAmount(address beneficiary) external view returns (uint256) {
        return _computeReleasableAmount(vestingSchedules[beneficiary]);
    }

    /**
     * @notice Emergency pause (requires PAUSER_ROLE)
     */
    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    /**
     * @notice Unpause
     */
    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    /**
     * @notice Update max transfer amount
     */
    function setMaxTransferAmount(uint256 newAmount) external onlyRole(GOVERNANCE_ROLE) {
        require(newAmount >= (TOTAL_SUPPLY * 100) / PERCENT_DENOMINATOR, "Too restrictive"); // Min 1%
        maxTransferAmount = newAmount;
        emit MaxTransferAmountUpdated(newAmount);
    }

    /**
     * @notice Update max wallet amount
     */
    function setMaxWalletAmount(uint256 newAmount) external onlyRole(GOVERNANCE_ROLE) {
        require(newAmount >= (TOTAL_SUPPLY * 200) / PERCENT_DENOMINATOR, "Too restrictive"); // Min 2%
        maxWalletAmount = newAmount;
        emit MaxWalletAmountUpdated(newAmount);
    }

    /**
     * @notice Exempt address from transfer limits (DEX, bridges, etc.)
     */
    function setExemptFromLimits(address account, bool exempt) 
        external 
        onlyRole(GOVERNANCE_ROLE) 
    {
        isExemptFromLimits[account] = exempt;
        emit ExemptionUpdated(account, exempt);
    }

    /**
     * @notice Override transfer to add anti-whale checks
     */
    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 amount
    ) internal override whenNotPaused {
        super._beforeTokenTransfer(from, to, amount);

        // Skip checks for minting/burning
        if (from == address(0) || to == address(0)) {
            return;
        }

        // Skip checks for exempt addresses
        if (isExemptFromLimits[from] || isExemptFromLimits[to]) {
            return;
        }

        // Anti-whale: Check max transfer amount
        require(amount <= maxTransferAmount, "Transfer exceeds max limit");

        // Anti-whale: Check max wallet amount
        require(
            balanceOf(to) + amount <= maxWalletAmount,
            "Recipient would exceed max wallet limit"
        );
    }

    // Required overrides for multiple inheritance

    function _afterTokenTransfer(address from, address to, uint256 amount)
        internal
        override(ERC20, ERC20Votes)
    {
        super._afterTokenTransfer(from, to, amount);
    }

    function _mint(address to, uint256 amount)
        internal
        override(ERC20, ERC20Votes)
    {
        super._mint(to, amount);
    }

    function _burn(address account, uint256 amount)
        internal
        override(ERC20, ERC20Votes)
    {
        super._burn(account, amount);
    }
}
