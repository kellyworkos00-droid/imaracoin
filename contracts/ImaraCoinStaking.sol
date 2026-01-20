// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title ImaraCoin Staking Contract
 * @notice Allows users to stake IMC tokens and earn rewards
 * @dev Simple staking with flexible APY, lockup periods, and early withdrawal penalties
 */
contract ImaraCoinStaking is ReentrancyGuard, Ownable, Pausable {
    using SafeERC20 for IERC20;

    IERC20 public immutable imaraCoin;

    // Staking tiers with different lockup periods and APYs
    struct StakingTier {
        uint256 lockupPeriod;    // In seconds
        uint256 apy;             // Annual Percentage Yield (basis points, e.g., 1000 = 10%)
        bool active;
    }

    // User staking info
    struct Stake {
        uint256 amount;
        uint256 startTime;
        uint256 tierId;
        uint256 rewardsClaimed;
    }

    // Tier configurations (can be expanded)
    mapping(uint256 => StakingTier) public stakingTiers;
    uint256 public tierCount;

    // User stakes
    mapping(address => Stake[]) public userStakes;

    // Total staked in contract
    uint256 public totalStaked;

    // Reward pool
    uint256 public rewardPool;

    // Early withdrawal penalty (basis points, e.g., 500 = 5%)
    uint256 public earlyWithdrawalPenalty = 500;

    uint256 private constant BASIS_POINTS = 10000;
    uint256 private constant SECONDS_PER_YEAR = 365 days;

    // Events
    event Staked(address indexed user, uint256 amount, uint256 tierId, uint256 stakeIndex);
    event Unstaked(address indexed user, uint256 amount, uint256 stakeIndex, bool early);
    event RewardsClaimed(address indexed user, uint256 amount, uint256 stakeIndex);
    event TierAdded(uint256 tierId, uint256 lockupPeriod, uint256 apy);
    event TierUpdated(uint256 tierId, uint256 apy, bool active);
    event RewardPoolFunded(uint256 amount);

    constructor(address _imaraCoin) Ownable(msg.sender) {
        require(_imaraCoin != address(0), "Invalid token address");
        imaraCoin = IERC20(_imaraCoin);

        // Initialize default tiers
        _addTier(30 days, 800);   // Tier 0: 30 days, 8% APY
        _addTier(90 days, 1200);  // Tier 1: 90 days, 12% APY
        _addTier(180 days, 1800); // Tier 2: 180 days, 18% APY
        _addTier(365 days, 2500); // Tier 3: 365 days, 25% APY
    }

    /**
     * @notice Add a new staking tier
     */
    function _addTier(uint256 lockupPeriod, uint256 apy) private {
        stakingTiers[tierCount] = StakingTier({
            lockupPeriod: lockupPeriod,
            apy: apy,
            active: true
        });
        emit TierAdded(tierCount, lockupPeriod, apy);
        tierCount++;
    }

    /**
     * @notice Update staking tier (governance function)
     */
    function updateTier(uint256 tierId, uint256 newApy, bool active) external onlyOwner {
        require(tierId < tierCount, "Invalid tier");
        stakingTiers[tierId].apy = newApy;
        stakingTiers[tierId].active = active;
        emit TierUpdated(tierId, newApy, active);
    }

    /**
     * @notice Fund reward pool
     */
    function fundRewardPool(uint256 amount) external {
        imaraCoin.safeTransferFrom(msg.sender, address(this), amount);
        rewardPool += amount;
        emit RewardPoolFunded(amount);
    }

    /**
     * @notice Stake tokens
     */
    function stake(uint256 amount, uint256 tierId) external nonReentrant whenNotPaused {
        require(amount > 0, "Cannot stake 0");
        require(tierId < tierCount, "Invalid tier");
        require(stakingTiers[tierId].active, "Tier not active");

        imaraCoin.safeTransferFrom(msg.sender, address(this), amount);

        userStakes[msg.sender].push(Stake({
            amount: amount,
            startTime: block.timestamp,
            tierId: tierId,
            rewardsClaimed: 0
        }));

        totalStaked += amount;

        emit Staked(msg.sender, amount, tierId, userStakes[msg.sender].length - 1);
    }

    /**
     * @notice Calculate pending rewards for a stake
     */
    function calculateRewards(address user, uint256 stakeIndex) public view returns (uint256) {
        require(stakeIndex < userStakes[user].length, "Invalid stake index");
        
        Stake memory userStake = userStakes[user][stakeIndex];
        StakingTier memory tier = stakingTiers[userStake.tierId];

        uint256 stakingDuration = block.timestamp - userStake.startTime;
        uint256 rewards = (userStake.amount * tier.apy * stakingDuration) / 
                         (BASIS_POINTS * SECONDS_PER_YEAR);

        return rewards - userStake.rewardsClaimed;
    }

    /**
     * @notice Claim rewards without unstaking
     */
    function claimRewards(uint256 stakeIndex) external nonReentrant {
        require(stakeIndex < userStakes[msg.sender].length, "Invalid stake index");

        uint256 rewards = calculateRewards(msg.sender, stakeIndex);
        require(rewards > 0, "No rewards to claim");
        require(rewardPool >= rewards, "Insufficient reward pool");

        userStakes[msg.sender][stakeIndex].rewardsClaimed += rewards;
        rewardPool -= rewards;

        imaraCoin.safeTransfer(msg.sender, rewards);

        emit RewardsClaimed(msg.sender, rewards, stakeIndex);
    }

    /**
     * @notice Unstake tokens
     */
    function unstake(uint256 stakeIndex) external nonReentrant {
        require(stakeIndex < userStakes[msg.sender].length, "Invalid stake index");

        Stake memory userStake = userStakes[msg.sender][stakeIndex];
        StakingTier memory tier = stakingTiers[userStake.tierId];

        uint256 stakingDuration = block.timestamp - userStake.startTime;
        bool isEarlyWithdrawal = stakingDuration < tier.lockupPeriod;

        // Calculate final rewards
        uint256 rewards = calculateRewards(msg.sender, stakeIndex);
        
        uint256 principalToReturn = userStake.amount;
        uint256 penalty = 0;

        // Apply early withdrawal penalty
        if (isEarlyWithdrawal) {
            penalty = (principalToReturn * earlyWithdrawalPenalty) / BASIS_POINTS;
            principalToReturn -= penalty;
            // Penalty goes back to reward pool
            rewardPool += penalty;
        }

        // Remove stake
        _removeStake(msg.sender, stakeIndex);
        totalStaked -= userStake.amount;

        // Ensure reward pool has enough
        if (rewards > rewardPool) {
            rewards = rewardPool;
        }
        rewardPool -= rewards;

        // Transfer principal + rewards
        imaraCoin.safeTransfer(msg.sender, principalToReturn + rewards);

        emit Unstaked(msg.sender, userStake.amount, stakeIndex, isEarlyWithdrawal);
        if (rewards > 0) {
            emit RewardsClaimed(msg.sender, rewards, stakeIndex);
        }
    }

    /**
     * @notice Remove stake from array (internal)
     */
    function _removeStake(address user, uint256 index) private {
        uint256 lastIndex = userStakes[user].length - 1;
        if (index != lastIndex) {
            userStakes[user][index] = userStakes[user][lastIndex];
        }
        userStakes[user].pop();
    }

    /**
     * @notice Get user's total staked amount
     */
    function getUserTotalStaked(address user) external view returns (uint256) {
        uint256 total = 0;
        for (uint256 i = 0; i < userStakes[user].length; i++) {
            total += userStakes[user][i].amount;
        }
        return total;
    }

    /**
     * @notice Get user's total pending rewards
     */
    function getUserTotalRewards(address user) external view returns (uint256) {
        uint256 total = 0;
        for (uint256 i = 0; i < userStakes[user].length; i++) {
            total += calculateRewards(user, i);
        }
        return total;
    }

    /**
     * @notice Get number of stakes for a user
     */
    function getUserStakeCount(address user) external view returns (uint256) {
        return userStakes[user].length;
    }

    /**
     * @notice Update early withdrawal penalty (governance)
     */
    function setEarlyWithdrawalPenalty(uint256 newPenalty) external onlyOwner {
        require(newPenalty <= 2000, "Penalty too high"); // Max 20%
        earlyWithdrawalPenalty = newPenalty;
    }

    /**
     * @notice Emergency pause
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @notice Unpause
     */
    function unpause() external onlyOwner {
        _unpause();
    }
}
