// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import "../AveyrinPublication.sol";

contract RejectingPublicationOwner {
    AveyrinPublication public immutable publication;

    constructor(address feed) {
        publication = new AveyrinPublication("{}", 1, feed, 3600, address(0));
    }

    receive() external payable {
        revert("Reject payment");
    }
}
