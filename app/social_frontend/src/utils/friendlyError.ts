import {
  BaseError,
  InsufficientFundsError,
  UserRejectedRequestError,
  ContractFunctionRevertedError,
} from "viem";

export function friendlyTransactionError(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((err) => err instanceof InsufficientFundsError)) {
      return "Insufficient funds. Your wallet does not have enough cryptocurrency to cover the publication fee and network costs.";
    }

    if (error.walk((err) => err instanceof UserRejectedRequestError)) {
      return "Transaction cancelled. You declined the request in your wallet.";
    }

    if (error.walk((err) => err instanceof ContractFunctionRevertedError)) {
      return "The transaction could not be completed because the smart contract rejected it.";
    }
  }

  const message = error instanceof Error ? error.message : String(error);

  const normalized = message.toLowerCase();

  if (
    normalized.includes("insufficient funds") ||
    normalized.includes("exceeds the balance")
  ) {
    return "Insufficient funds. Add cryptocurrency to your wallet to cover the publication fee and network costs.";
  }

  if (
    normalized.includes("user rejected") ||
    normalized.includes("user denied")
  ) {
    return "Transaction cancelled. You declined the request in your wallet.";
  }

  if (
    normalized.includes("failed to fetch") ||
    normalized.includes("network request failed")
  ) {
    return "Unable to connect to the blockchain network. Check your connection and try again.";
  }

  return "Something went wrong while processing your transaction. Please try again.";
}
