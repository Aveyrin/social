// SPDX-License-Identifier: UNLICENSED
// You must legally be 18+ years or older to use this contract
pragma solidity ^0.8.28;

import {AggregatorV3Interface} from "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

/// @notice Public, immutable publication data. Nothing stored here is private.
contract AveyrinPublication {
    struct Profile {
        bytes32 genome;
        bytes32 attributes;
        string contact;
        string photoUrl;
        address author;
        uint64 createdAt;
    }

    string public schema;
    address payable public immutable aveyrin;
    address payable public immutable recipient;
    uint256 public immutable usdFeeCents;
    AggregatorV3Interface public immutable priceFeed;
    AggregatorV3Interface public immutable sequencerFeed;
    uint256 public immutable maxPriceAge;
    bool private publishing;
    Profile[] internal profiles;

    event ProfilePublished(uint256 indexed index, address indexed author);

    constructor(string memory schema_, uint256 usdFeeCents_, address priceFeed_, uint256 maxPriceAge_, address sequencerFeed_) {
        require(bytes(schema_).length > 0, "Empty schema");
        require(usdFeeCents_ <= 1_000_000_000, "Fee too large");
        require(priceFeed_.code.length != 0 && maxPriceAge_ > 0, "Invalid price feed");
        if (sequencerFeed_ != address(0)) require(sequencerFeed_.code.length != 0, "Invalid sequencer feed");
        uint8 decimals = AggregatorV3Interface(priceFeed_).decimals();
        require(decimals <= 18, "Unsupported price decimals");
        schema = schema_;
        recipient = payable(msg.sender);
        aveyrin = payable(0x9332819955335ed6f7170Af1335C22a5F2FdeaAD);
        usdFeeCents = usdFeeCents_;
        priceFeed = AggregatorV3Interface(priceFeed_);
        sequencerFeed = AggregatorV3Interface(sequencerFeed_);
        maxPriceAge = maxPriceAge_;
    }

    function publicationFee() public view returns (uint256) {
        if (address(sequencerFeed) != address(0)) {
            (, int256 status, uint256 startedAt,,) = sequencerFeed.latestRoundData();
            require(status == 0 && startedAt != 0 && startedAt <= block.timestamp &&
                block.timestamp - startedAt > 1 hours, "Sequencer unavailable");
        }
        (uint80 roundId, int256 price,, uint256 updatedAt, uint80 answeredInRound) = priceFeed.latestRoundData();
        require(roundId != 0 && price > 0 && updatedAt != 0 && updatedAt <= block.timestamp &&
            block.timestamp - updatedAt <= maxPriceAge && answeredInRound >= roundId, "Invalid or stale price");
        uint8 decimals = priceFeed.decimals();
        require(decimals <= 18, "Unsupported price decimals");
        uint256 numerator = usdFeeCents * (10 ** decimals) * 1e16;
        uint256 divisor = uint256(price);
        return numerator / divisor + (numerator % divisor == 0 ? 0 : 1);
    }

    function profileCount() external view returns (uint256) {
        return profiles.length;
    }

    function getProfile(uint256 index) external view returns (Profile memory) {
        return profiles[index];
    }

    function publish(
        bytes32 genome,
        bytes32 attributes,
        string calldata contact,
        string calldata photoUrl
    ) external payable {
        require(!publishing, "Reentrant publish");
        publishing = true;
        uint256 requiredFee = publicationFee();
        require(msg.value >= requiredFee, "Insufficient publication fee");
        require(bytes(contact).length > 0 && bytes(contact).length <= 128, "Invalid contact");
        require(bytes(photoUrl).length <= 2048, "Photo URL too long");

        uint256 index = profiles.length;
        profiles.push(Profile(genome, attributes, contact, photoUrl, msg.sender, uint64(block.timestamp)));
        _afterPublish(index, genome, attributes);
        emit ProfilePublished(index, msg.sender);

        if (requiredFee != 0) {
            uint256 aveyrinShare = requiredFee / 5;
            uint256 recipientShare = requiredFee - aveyrinShare;

            // Send 20% to Aveyrin
            (bool aveyrinPaid, ) = aveyrin.call{value: aveyrinShare}("");
            require(aveyrinPaid, "Aveyrin payment failed");

            // Send 80% to the contract deployer
            (bool recipientPaid, ) = recipient.call{value: recipientShare}("");
            require(recipientPaid, "Recipient payment failed");
        }

        if (msg.value > requiredFee) {
            (bool refunded, ) = msg.sender.call{value: msg.value - requiredFee}("");
            require(refunded, "Fee refund failed");
        }
        publishing = false;
    }

    function _afterPublish(uint256, bytes32, bytes32) internal virtual {}
}
