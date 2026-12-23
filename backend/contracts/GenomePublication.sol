// SPDX-License-Identifier: UNLICENSED
// You must legally be 18+ years or older to use this contract
pragma solidity ^0.8.28;

import "./AveyrinPublication.sol";

contract GenomePublication is AveyrinPublication {
    struct Field {
        uint16 shift;
        uint16 width;
        uint16 choices;
        bool multi;
    }

    struct Bank {
        bool exists;
        uint256[] profiles;
    }

    Field[] private genomeFields;
    Field[] private attributeFields;
    uint16 public immutable genomeBits;
    uint16 public immutable attributeBits;
    bool public immutable hasLocation;
    bool public immutable hasHometown;
    mapping(bytes32 => Bank) private banks;
    bytes32[] private genomes;
    mapping(uint16 => bytes32[]) private locationBanks;
    mapping(uint16 => mapping(uint256 => mapping(uint256 => uint256))) private genomeSummary;
    mapping(uint16 => mapping(uint256 => mapping(uint256 => uint256))) private attributeSummary;
    mapping(uint16 => mapping(uint256 => uint256)) private locationBitmap;
    uint256 private constant SUMMARY_SIZE = 32;
    uint256 private constant SCAN_LIMIT = 256;

    constructor(
        string memory schema_,
        uint256 usdFeeCents_,
        address priceFeed_,
        uint256 maxPriceAge_,
        address sequencerFeed_,
        Field[] memory genomeFields_,
        Field[] memory attributeFields_,
        uint16 genomeBits_,
        uint16 attributeBits_,
        bool hasLocation_,
        bool hasHometown_
    ) AveyrinPublication(schema_, usdFeeCents_, priceFeed_, maxPriceAge_, sequencerFeed_) {
        require(genomeBits_ <= 256 && (!hasLocation_ || genomeBits_ >= 16), "Invalid genome width");
        require(attributeBits_ <= 256 && (!hasHometown_ || attributeBits_ >= 16), "Invalid attribute width");
        genomeBits = genomeBits_;
        attributeBits = attributeBits_;
        hasLocation = hasLocation_;
        hasHometown = hasHometown_;
        _saveFields(genomeFields, genomeFields_, genomeBits_, hasLocation_);
        _saveFields(attributeFields, attributeFields_, attributeBits_, hasHometown_);
    }

    function _saveFields(Field[] storage target, Field[] memory fields, uint16 bits, bool hasGeo) private {
        require(fields.length <= 100, "Too many fields");
        uint256 expected = hasGeo ? 16 : 0;
        for (uint256 i = 0; i < fields.length; i++) {
            Field memory f = fields[i];
            require(f.width > 0 && f.choices > 0 && f.choices <= 512, "Invalid field");
            if (f.multi) require(f.width == f.choices, "Invalid multi field");
            else require(f.width <= 10 && (1 << f.width) > f.choices, "Invalid single field");
            expected += f.width;
            require(expected <= bits && f.shift == bits - expected, "Invalid field layout");
            target.push(f);
        }
        require(expected == bits, "Invalid field layout");
    }

    function _afterPublish(uint256 index, bytes32 genome, bytes32 attributes) internal override {
        uint256 genomeData = uint256(genome);
        uint256 attributeData = uint256(attributes);
        require(genomeData >> genomeBits == 0 && attributeData >> attributeBits == 0, "Invalid encoding width");
        _validateLocation(genomeData, genomeBits, hasLocation);
        _validateLocation(attributeData, attributeBits, hasHometown);
        Bank storage bank = banks[genome];
        if (!bank.exists) {
            bank.exists = true;
            uint256 genomeIndex = genomes.length;
            genomes.push(genome);
            _indexFields(genomeFields, genomeSummary, genomeData, genomeIndex);
            if (hasLocation) {
                uint16 location = uint16(genomeData >> (genomeBits - 16));
                if (location & 0x8000 != 0) locationBanks[location].push(genome);
            }
        }
        bank.profiles.push(index);
        if (hasLocation) {
            uint16 location = uint16(genomeData >> (genomeBits - 16));
            if (location != 0) locationBitmap[location][index / 256] |= uint256(1) << (index % 256);
        }
        _indexFields(attributeFields, attributeSummary, attributeData, index);
    }

    function _validateLocation(uint256 data, uint16 bits, bool enabled) private pure {
        if (enabled) {
            uint16 location = uint16(data >> (bits - 16));
            require(location == 0 || location & 0x8000 != 0, "Invalid location");
        }
    }

    function _indexFields(
        Field[] storage fields,
        mapping(uint16 => mapping(uint256 => mapping(uint256 => uint256))) storage summaries,
        uint256 data,
        uint256 index
    ) private {
        for (uint16 i = 0; i < fields.length; i++) {
            Field storage f = fields[i];
            uint256 value = _fieldValue(f, data);
            if (f.multi) {
                if (value != 0) summaries[i][index / SUMMARY_SIZE][0] |= value;
            } else {
                require(value <= f.choices, "Invalid indexed value");
                if (value != 0) {
                    uint256 option = value - 1;
                    summaries[i][index / SUMMARY_SIZE][option / 256] |= uint256(1) << (option % 256);
                }
            }
        }
    }

    function _fieldValue(Field storage field, uint256 data) private view returns (uint256) {
        uint256 mask = field.width == 256 ? type(uint256).max : (uint256(1) << field.width) - 1;
        return (data >> field.shift) & mask;
    }

    function _optionMask(Field storage field, uint16 option) private view returns (uint256) {
        return uint256(1) << (field.multi ? field.width - option - 1 : option % 256);
    }

    function _matches(Field storage field, uint256 data, uint16 option, uint256 mask)
        private view returns (bool)
    {
        uint256 value = _fieldValue(field, data);
        return field.multi ? value & mask != 0 : value == uint256(option) + 1;
    }

    function choiceBankPage(uint8 group, uint16 field, uint16 option, uint256 offset, uint256 limit)
        external view returns (bytes32[] memory result, bool more, uint256 nextOffset)
    {
        require(group == 0, "Invalid group");
        require(field < genomeFields.length && option < genomeFields[field].choices, "Invalid choice");
        require(limit > 0 && limit <= 100, "Invalid page size");
        Field storage f = genomeFields[field];
        uint256 mask = _optionMask(f, option);
        uint256 partition = f.multi ? 0 : option / 256;
        bytes32[] memory found = new bytes32[](limit);
        uint256 count;
        uint256 cursor = offset;
        uint256 scanned;
        while (cursor < genomes.length && count < limit && scanned < SCAN_LIMIT) {
            uint256 blockIndex = cursor / SUMMARY_SIZE;
            if (genomeSummary[field][blockIndex][partition] & mask == 0) {
                uint256 end = (blockIndex + 1) * SUMMARY_SIZE;
                uint256 skip = end - cursor;
                if (skip > SCAN_LIMIT - scanned) skip = SCAN_LIMIT - scanned;
                if (skip > genomes.length - cursor) skip = genomes.length - cursor;
                cursor += skip;
                scanned += skip;
            } else {
                bytes32 genome = genomes[cursor];
                if (_matches(f, uint256(genome), option, mask)) found[count++] = genome;
                cursor++;
                scanned++;
            }
        }
        result = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) result[i] = found[i];
        more = cursor < genomes.length;
        nextOffset = cursor;
    }

    function locationBankPage(uint16 location, uint256 offset, uint256 limit)
        external view returns (bytes32[] memory result, bool more)
    {
        require(hasLocation && location & 0x8000 != 0, "Invalid location");
        return _bankPage(locationBanks[location], offset, limit);
    }

    function bankPage(uint256 offset, uint256 limit) external view returns (bytes32[] memory result, bool more) {
        return _bankPage(genomes, offset, limit);
    }

    function bankProfilePage(bytes32 genome, uint256 offset, uint256 limit)
        external view returns (uint256[] memory result, bool more)
    {
        return _profilePage(banks[genome].profiles, offset, limit);
    }

    function attributeProfilePage(uint16 field, uint16 option, uint16 location, uint256 offset, uint256 limit)
        external view returns (uint256[] memory result, bool more, uint256 nextOffset)
    {
        require(field < attributeFields.length && option < attributeFields[field].choices, "Invalid choice");
        require(limit > 0 && limit <= 100, "Invalid page size");
        require(location == 0 || (hasLocation && location & 0x8000 != 0), "Invalid location");
        return _attributePage(field, option, location, offset, limit);
    }

    function _attributePage(
        uint16 field,
        uint16 option,
        uint16 location,
        uint256 offset,
        uint256 limit
    ) private view returns (uint256[] memory result, bool more, uint256 nextOffset) {
        uint256[] memory found = new uint256[](limit);
        uint256 count;
        uint256 cursor = offset;
        uint256 scanned;
        Field storage f = attributeFields[field];
        uint256 mask = _optionMask(f, option);
        uint256 partition = f.multi ? 0 : option / 256;
        while (cursor < profiles.length && count < limit && scanned < SCAN_LIMIT) {
            uint256 blockIndex = cursor / SUMMARY_SIZE;
            if (attributeSummary[field][blockIndex][partition] & mask == 0) {
                uint256 end = (blockIndex + 1) * SUMMARY_SIZE;
                uint256 skip = end - cursor;
                if (skip > SCAN_LIMIT - scanned) skip = SCAN_LIMIT - scanned;
                if (skip > profiles.length - cursor) skip = profiles.length - cursor;
                cursor += skip;
                scanned += skip;
            } else {
                bool inLocation = location == 0 || locationBitmap[location][cursor / 256] & (uint256(1) << (cursor % 256)) != 0;
                if (inLocation && _matches(f, uint256(profiles[cursor].attributes), option, mask)) found[count++] = cursor;
                cursor++;
                scanned++;
            }
        }
        result = new uint256[](count);
        for (uint256 i = 0; i < count; i++) result[i] = found[i];
        more = cursor < profiles.length;
        nextOffset = cursor;
    }

    function _pageSize(uint256 length, uint256 offset, uint256 limit) private pure returns (uint256) {
        require(limit > 0 && limit <= 100, "Invalid page size");
        if (offset >= length) return 0;
        uint256 remaining = length - offset;
        return remaining < limit ? remaining : limit;
    }

    function _bankPage(bytes32[] storage source, uint256 offset, uint256 limit)
        private view returns (bytes32[] memory result, bool more)
    {
        uint256 count = _pageSize(source.length, offset, limit);
        result = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) result[i] = source[offset + i];
        more = count > 0 && offset + count < source.length;
    }

    function _profilePage(uint256[] storage source, uint256 offset, uint256 limit)
        private view returns (uint256[] memory result, bool more)
    {
        uint256 count = _pageSize(source.length, offset, limit);
        result = new uint256[](count);
        for (uint256 i = 0; i < count; i++) result[i] = source[offset + i];
        more = count > 0 && offset + count < source.length;
    }
}
