<script setup lang="ts">
import Header from "./Header.vue";
</script>

<template>
  <Header />
  <main class="app-shell app-page">
    <p class="!text-[12px]">
      <span>
        By using this site & service, you agree to the
        <a
          href="https://aveyrin.com/terms"
          target="_blank"
          rel="noopener noreferrer"
          class="text-red-900 underline hover:text-red-950"
          @click.stop
          >Terms of Service</a
        >
        ,
        <a
          href="https://aveyrin.com/privacy"
          target="_blank"
          rel="noopener noreferrer"
          class="text-red-900 underline hover:text-red-950"
          @click.stop
          >Privacy Policy</a
        >
        , &
        <a
          href="https://aveyrin.com/constitution"
          target="_blank"
          rel="noopener noreferrer"
          class="text-red-900 underline hover:text-red-950"
          @click.stop
          >The Constitution of Aveyrin</a
        >.
      </span>
    </p>

    <div class="app-hero">
      <p class="app-eyebrow">We're here to help</p>
      <h1 class="app-title">Let's get you started.</h1>
      <p class="app-intro">
        A simple guide to setting up a wallet, trying the app and sharing your
        profile.
      </p>
    </div>

    <section class="app-card mt-6">
      <h2 class="app-heading">1. Set up a wallet</h2>
      <p class="mt-2">
        Install
        <a
          href="https://metamask.com/download"
          target="_blank"
          rel="noopener noreferrer"
          style="color: #ff0000; text-decoration: underline"
        >
          MetaMask
        </a>
        from its official website or mobile app store. Create a wallet and store
        its recovery phrase offline. Never share it, enter it into this site or
        any other site.
        <br /><br />
        On mobile, open this app in the MetaMask app's built-in browser.
      </p>
    </section>

    <section class="app-card mt-6">
      <h2 class="app-heading">2. Obtain POL</h2>
      <p class="mt-2">
        For real use, buy Polygon's POL (or relevant coin for desired network)
        on a supported exchange such as Coinbase. In MetaMask, select the
        account you want to fund and copy its public address. In Coinbase,
        choose the send or withdraw option, select POL, paste the address and
        choose the Polygon network if offered. Carefully compare the full
        address and network on both sides before confirming. Consider sending a
        small amount first, and wait for confirmation. Exchange availability,
        minimums and fees vary; their screens may change. Testnet POL is
        separate and has no mainnet value.
      </p>
      <svg
        viewBox="0 0 640 130"
        role="img"
        aria-label="Diagram: exchange sends POL over Polygon to your wallet"
        class="mt-4 w-full"
      >
        <rect
          x="4"
          y="12"
          width="172"
          height="90"
          rx="12"
          fill="#222"
          stroke="#aaa"
        />
        <text x="90" y="52" text-anchor="middle" fill="white" font-size="18">
          Exchange
        </text>
        <text x="90" y="78" text-anchor="middle" fill="white" font-size="14">
          Send POL
        </text>
        <path d="M185 57 H235" stroke="white" stroke-width="3" />
        <path
          d="M225 47 L237 57 L225 67"
          fill="none"
          stroke="white"
          stroke-width="3"
        />
        <rect
          x="245"
          y="12"
          width="150"
          height="90"
          rx="12"
          fill="#222"
          stroke="#aaa"
        />
        <text x="320" y="52" text-anchor="middle" fill="white" font-size="18">
          Polygon
        </text>
        <text x="320" y="78" text-anchor="middle" fill="white" font-size="14">
          Check network
        </text>
        <path d="M405 57 H455" stroke="white" stroke-width="3" />
        <path
          d="M445 47 L457 57 L445 67"
          fill="none"
          stroke="white"
          stroke-width="3"
        />
        <rect
          x="465"
          y="12"
          width="171"
          height="90"
          rx="12"
          fill="#222"
          stroke="#aaa"
        />
        <text x="550" y="52" text-anchor="middle" fill="white" font-size="18">
          MetaMask
        </text>
        <text x="550" y="78" text-anchor="middle" fill="white" font-size="14">
          Your address
        </text>
      </svg>

      <h2 class="app-heading">MetaMask Address Copy</h2>
      <p class="mt-2">Send your Exchange coin to your MetaMask address.</p>
      <img src="/images/meta_mask_address.jpg" alt="" />

      <h2 class="app-heading">Exchange POL Purchase Example on Coinbase</h2>
      <p class="mt-2">
        <a
          href="https://www.coinbase.com/blog/send-and-receive-crypto-on-multiple-networks-starting-with-polygon-and-solana"
          target="_blank"
          rel="noopener noreferrer"
          style="color: #ff0000; text-decoration: underline"
          >Purchase and send coin to your MetaMask address.</a
        >
      </p>
      <img src="/images/purchasing_POL.jpg" alt="" />
    </section>

    <section class="app-card mt-6">
      <div class="mb-8">
        <img src="/images/examples/4.png" alt="" />
      </div>
      <h2 class="app-heading">3. Connect and create a profile</h2>
      <p class="mt-2">
        Open the creation page and choose a trusted publication. If it is not
        listed, choose Add a publication, enter its name and contract address,
        and select the correct network. The list is saved only in this browser.
        Choose your contact platform and enter its public username (for example,
        a Signal username such as river.42), optionally add a direct HTTPS photo
        link, and choose only the profile fields you want to publish. Selecting
        a location or hometown uses map tiles from OpenStreetMap. Both are
        optional and publicly stored as approximate three-character codes;
        hometown is not part of the searchable genome.
      </p>
      <p class="mt-2">
        Read the permanent-publication warning, confirm your age and consent,
        and use Connect wallet to estimate to see the approximate cost before
        choosing Publish with MetaMask. Estimating sends your current profile
        details to the selected network's RPC provider. On supported live
        networks, the optional gas-cost USD estimate comes from Coinbase;
        Coinbase receives a request from your browser, but not your wallet
        address or profile. Test coins have no USD value here. Estimates can
        change and some networks have additional fees. Approve the connection
        and network switch if prompted. Check the contract address, publication
        fee and network gas fee in MetaMask before confirming. Wait for the app
        to show confirmation, then open Discovery and select the same
        publication.
      </p>
      <p class="mt-2 font-semibold">
        Published data is public and permanent, including encoded attributes,
        location, usernames and photo links. Encoding is not encryption. Do not
        submit anything you may later want to remove or keep private.
      </p>
      <p class="mt-2">
        Signal is recommended only when its phone number visibility is set to
        "Nobody". Changing a Signal username does not remove a username already
        published on the blockchain. Do not include any identifiable information
        in your Signal username.
      </p>
      <p class="mt-2">
        The platform and username are stored together as public text, such as
        "Signal: river.42". Both count toward the 128-byte contact limit.
        Existing contacts without a platform remain visible as originally
        published.
      </p>
      <p class="mt-2">
        Signal is selected by default. Enter your complete Signal username
        including the period and numbers; the format check cannot verify that
        the account exists or belongs to you.
      </p>
    </section>

    <div class="app-hero mt-8">
      <p class="app-eyebrow">We're here to help</p>
      <h1 class="app-title">Discovering More</h1>
      <p class="app-intro">Navigating the discovery feed</p>
    </div>

    <section class="app-card mt-6">
      <div class="mb-8">
        <img src="/images/examples/1.png" alt="" />
      </div>
      <h2 class="app-heading">Discovery</h2>
      <p class="mt-8">
        Open the discovery feed to explore content from various users and
        communities. You can scroll through the feed to see recent posts,
        interact with them, and discover new connections. Use the search and
        filter options to find specific topics or users of interest.
      </p>
    </section>

    <div class="app-hero mt-8">
      <p class="app-eyebrow">We're here to help</p>
      <h1 class="app-title">Build Your Own</h1>
      <p class="app-intro">Design & Publish your own community</p>
    </div>

    <section class="app-card mt-6">
      <div class="mb-8">
        <img src="/images/examples/3.png" alt="" />
      </div>
      <h2 class="app-heading">Create your own publication</h2>
      <p class="mt-2">
        Open Publication Studio, choose a network and enter a name and profile
        fee in USD. The publication contract converts that fee to network
        currency using a Chainlink price feed at submission. A stale feed or
        sequencer outage prevents submission. Local testing uses a mock feed.
        For Amoy, the existing price adapter is filled in automatically; you can
        reuse it without deploying another. The adapter derives POL/USD from two
        Chainlink feeds; independently verify their addresses and freshness. You
        may optionally use another trusted adapter. The name is permanently
        stored in the contract's schema and appears when the publication loads.
        Older contracts without an on-chain name use the label saved in this
        browser. The included questions are ready to deploy, or you can edit
        them without code. Use Restore default questions to start over, or open
        the advanced JSON editor if you prefer. Connect the deployment wallet
        and check its displayed address. Review the cost estimate and permanent
        settings before confirming in MetaMask.
      </p>
      <p class="mt-2">
        After confirmation, save the displayed network, chain ID, address and
        transaction hash. If browser storage fails, your contract was still
        created; add its address manually rather than deploying again. Other
        people can add the same address and network to their publication lists.
        If MetaMask cannot switch to a network, add it there first.
      </p>
      <p class="mt-2">
        Under Share your publication, enter the main website URL and copy the
        link to share it. You can also use Share selected publication in the
        publication selector later. Anyone opening the link can review the
        address, network and RPC before adding it. Only use links and providers
        you trust. The link exposes the RPC URL, so never include private API
        keys or secrets. Localhost addresses only work on the recipient's own
        computer.
      </p>
    </section>
  </main>
</template>
