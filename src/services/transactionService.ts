import { firestore } from "@/config/firebase";
import { colors } from "@/constants/theme";
import { ResponseType, TransactionType, WalletType } from "@/types";
import { getLast12Months, getLast7Days, getYearsRange } from "@/utils/common";
import { scale } from "@/utils/styling";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { uploadImageToCloudinary } from "./imageService";
import { createOrUpdateWallet } from "./walletService";

function removeUndefinedFields<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([_, v]) => v !== undefined)) as Partial<T>;
}

export const createOrUpdateTransaction = async (
  transactionData: Partial<TransactionType>
): Promise<ResponseType> => {
  try {
    const { id, type, walletId, amount, image } = transactionData;

    if (!walletId || !amount || amount <= 0 || !type) {
      return { success: false, msg: "Invalid transaction data" };
    }

    if (id) {
      const oldTransactionRef = doc(firestore, "transactions", id);
      const oldTransactionSnapshot = await getDoc(oldTransactionRef);
      const oldTransaction = oldTransactionSnapshot.data() as TransactionType;

      const shouldRevertOriginal =
        oldTransaction.type !== type ||
        oldTransaction.amount !== amount ||
        oldTransaction.walletId !== walletId;

      if (shouldRevertOriginal) {
        const res = await revertAndUpdateWallet(oldTransaction, Number(amount), type, walletId);
        if (!res?.success) return res;
      }
    } else {
      const res = await updateWalletForNewTransaction(walletId!, Number(amount!), type);
      if (!res?.success) return res;
    }

    if (image) {
      const uploadResponse = await uploadImageToCloudinary(image, "transactions");
      if (!uploadResponse.success) {
        return { success: false, msg: uploadResponse.msg };
      }
      transactionData.image = uploadResponse.data;
    }

    const transactionRef = id
      ? doc(firestore, "transactions", id)
      : doc(collection(firestore, "transactions"));

    const cleanedTransactionData = removeUndefinedFields(transactionData);
    await setDoc(transactionRef, cleanedTransactionData, { merge: true });

    return {
      success: true,
      data: { ...cleanedTransactionData, id: transactionRef.id },
    };
  } catch (error: any) {
    console.error("Error creating or updating transaction:", error);
    return { success: false, msg: error.message };
  }
};

const updateWalletForNewTransaction = async (walletId: string, amount: number, type: string) => {
  try {
    const walletRef = doc(firestore, "wallets", walletId);
    const walletSnapshot = await getDoc(walletRef);
    if (!walletSnapshot.exists()) return { success: false, msg: "Wallet not found" };

    const walletData = walletSnapshot.data() as WalletType;

    if (type === "expense" && walletData.amount! - amount < 0) {
      return { success: false, msg: "Selected wallet don't have enough balance" };
    }

    const updatedType = type === "income" ? "totalIncome" : "totalExpenses";
    const updatedWalletAmount =
      type === "income" ? Number(walletData.amount) + amount : Number(walletData.amount) - amount;
    const updatedTotals =
      type === "income"
        ? Number(walletData.totalIncome) + amount
        : Number(walletData.totalExpenses) + amount;

    await updateDoc(walletRef, {
      amount: updatedWalletAmount,
      [updatedType]: updatedTotals,
    });

    return { success: true, msg: "Wallet updated successfully" };
  } catch (error: any) {
    console.error("Error updating wallet for new transaction:", error);
    return { success: false, msg: error.message };
  }
};

const revertAndUpdateWallet = async (
  oldTransaction: TransactionType,
  newTransactionAmount: number,
  newTransactionType: string,
  newWalletId: string
) => {
  try {
    const originalWalletSnapshot = await getDoc(doc(firestore, "wallets", oldTransaction.walletId));
    const originalWallet = originalWalletSnapshot.data() as WalletType;

    let newWalletSnapshot = await getDoc(doc(firestore, "wallets", newWalletId));
    let newWallet = newWalletSnapshot.data() as WalletType;

    const revertType = oldTransaction.type === "income" ? "totalIncome" : "totalExpenses";
    const revertIncomeExpense =
      oldTransaction.type === "income" ? -Number(oldTransaction.amount) : Number(oldTransaction.amount);

    const revertedWalletAmount = Number(originalWallet.amount) + revertIncomeExpense;
    const revertedIncomeExpenseAmount =
      Number(originalWallet[revertType]) - Number(oldTransaction.amount);

    if (newTransactionType === "expense") {
      if (oldTransaction.walletId === newWalletId && revertedWalletAmount < newTransactionAmount) {
        return { success: false, msg: "Selected wallet don't have enough balance" };
      }
      if (newWallet.amount! < newTransactionAmount) {
        return { success: false, msg: "Selected wallet don't have enough balance" };
      }
    }

    await createOrUpdateWallet({
      id: oldTransaction.walletId,
      amount: revertedWalletAmount,
      [revertType]: revertedIncomeExpenseAmount,
    });

    newWalletSnapshot = await getDoc(doc(firestore, "wallets", newWalletId));
    newWallet = newWalletSnapshot.data() as WalletType;

    const updatedType = newTransactionType === "income" ? "totalIncome" : "totalExpenses";
    const updatedTransactionAmount = Number(newTransactionAmount);

    const newWalletAmount =
      newTransactionType === "income"
        ? Number(newWallet.amount) + updatedTransactionAmount
        : Number(newWallet.amount) - updatedTransactionAmount;

    const newIncomeExpenseAmount =
      newTransactionType === "income"
        ? Number(newWallet.totalIncome) + updatedTransactionAmount
        : Number(newWallet.totalExpenses) + updatedTransactionAmount;

    await createOrUpdateWallet({
      id: newWalletId,
      amount: newWalletAmount,
      [updatedType]: newIncomeExpenseAmount,
    });

    return { success: true };
  } catch (error: any) {
    console.error("Error updating wallet for transaction update:", error);
    return { success: false, msg: error.message };
  }
};

export const deleteTransaction = async (transactionId: string, walletId: string) => {
  try {
    const transactionRef = doc(firestore, "transactions", transactionId);
    const transactionSnapsShot = await getDoc(transactionRef);
    if (!transactionSnapsShot.exists()) return { success: false, msg: "Transaction not found" };

    const transactionData = transactionSnapsShot.data() as TransactionType;
    const transactionType = transactionData.type;
    const transactionAmount = transactionData.amount;

    const newWalletSnapshot = await getDoc(doc(firestore, "wallets", walletId));
    const walletData = newWalletSnapshot.data() as WalletType;

    const updatedType = transactionType === "income" ? "totalIncome" : "totalExpenses";
    const newWalletAmount =
      walletData.amount! - (transactionType === "income" ? transactionAmount : -transactionAmount);
    const newIncomeExpenseAmount = walletData[updatedType]! - transactionAmount;

    if (transactionType === "expense" && newWalletAmount < 0) {
      return { success: false, msg: "You cannot delete this transaction" };
    }

    await createOrUpdateWallet({
      id: walletId,
      amount: newWalletAmount,
      [updatedType]: newIncomeExpenseAmount,
    });

    await deleteDoc(transactionRef);
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting transaction:", error);
    return { success: false, msg: error.message };
  }
};

export const fetchWeeklyStats = async (uid: string): Promise<ResponseType> => {
  try {
    const today = new Date();
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 7);

    const transactionQuery = query(
      collection(firestore, "transactions"),
      where("date", ">=", Timestamp.fromDate(sevenDaysAgo)),
      where("date", "<=", Timestamp.fromDate(today)),
      orderBy("date", "desc"),
      where("uid", "==", uid)
    );

    const querySnapshot = await getDocs(transactionQuery);
    const weeklyDays = getLast7Days();
    const transactions: TransactionType[] = [];

    querySnapshot.forEach((docSnap) => {
      const transaction = docSnap.data() as TransactionType;
      transaction.id = docSnap.id;
      transactions.push(transaction);

      const transactionDate = (transaction.date as Timestamp).toDate().toISOString().split("T")[0];
      const dayData = weeklyDays.find((day) => day.date === transactionDate);
      if (dayData) {
        if (transaction.type === "income") dayData.income += transaction.amount;
        if (transaction.type === "expense") dayData.expense += transaction.amount;
      }
    });

    const stats = weeklyDays.flatMap((day) => [
      {
        value: day.income,
        label: day.day,
        spacing: scale(4),
        labelWidth: scale(30),
        frontColor: colors.rose,
      },
      { value: day.expense, frontColor: colors.rose },
    ]);

    return { success: true, data: { stats, transactions } };
  } catch (error: any) {
    console.error("Error fetching weekly stats:", error);
    return { success: false, msg: error.message };
  }
};

export const fetchMonthlyStats = async (uid: string): Promise<ResponseType> => {
  try {
    const today = new Date();
    const twelveMonthsAgo = new Date(today);
    twelveMonthsAgo.setMonth(today.getMonth() - 12);

    const transactionQuery = query(
      collection(firestore, "transactions"),
      where("date", ">=", Timestamp.fromDate(twelveMonthsAgo)),
      where("date", "<=", Timestamp.fromDate(today)),
      orderBy("date", "desc"),
      where("uid", "==", uid)
    );

    const querySnapshot = await getDocs(transactionQuery);
    const monthlyData = getLast12Months();
    const transactions: TransactionType[] = [];

    querySnapshot.forEach((docSnap) => {
      const transaction = docSnap.data() as TransactionType;
      transaction.id = docSnap.id;
      transactions.push(transaction);

      const transactionDate = (transaction.date as Timestamp).toDate();
      const monthName = transactionDate.toLocaleString("default", { month: "short" });
      const shortYear = transactionDate.getFullYear().toString().slice(-2);

      const monthData = monthlyData.find((month) => month.month === `${monthName} ${shortYear}`);
      if (monthData) {
        if (transaction.type === "income") monthData.income += transaction.amount;
        if (transaction.type === "expense") monthData.expense += transaction.amount;
      }
    });

    const stats = monthlyData.flatMap((month) => [
      {
        value: month.income,
        label: month.month,
        spacing: scale(4),
        labelWidth: scale(30),
        frontColor: colors.rose,
      },
      { value: month.expense, frontColor: colors.rose },
    ]);

    return { success: true, data: { stats, transactions } };
  } catch (error: any) {
    console.error("Error fetching monthly stats:", error);
    return { success: false, msg: error.message };
  }
};

export const fetchYearlyStats = async (uid: string): Promise<ResponseType> => {
  try {
    const transactionQuery = query(
      collection(firestore, "transactions"),
      orderBy("date", "desc"),
      where("uid", "==", uid)
    );

    const querySnapshot = await getDocs(transactionQuery);
    const transactions: TransactionType[] = [];

    const firstTransaction = querySnapshot.docs.reduce((earliest, docSnap) => {
      const transactionDate = docSnap.data().date.toDate();
      return transactionDate < earliest ? transactionDate : earliest;
    }, new Date());

    const firstYear = firstTransaction.getFullYear();
    const currentYear = new Date().getFullYear();
    const yearlyData = getYearsRange(firstYear, currentYear);

    querySnapshot.forEach((docSnap) => {
      const transaction = docSnap.data() as TransactionType;
      transaction.id = docSnap.id;
      transactions.push(transaction);

      const transactionYear = (transaction.date as Timestamp).toDate().getFullYear();
      const yearData = yearlyData.find((item: any) => item.year === transactionYear.toString());
      if (yearData) {
        if (transaction.type === "income") yearData.income += transaction.amount;
        if (transaction.type === "expense") yearData.expense += transaction.amount;
      }
    });

    const stats = yearlyData.flatMap((year: any) => [
      {
        value: year.income,
        label: year.year,
        spacing: scale(4),
        labelWidth: scale(35),
        frontColor: colors.rose,
      },
      { value: year.expense, frontColor: colors.rose },
    ]);

    return { success: true, data: { stats, transactions } };
  } catch (error: any) {
    console.error("Error fetching yearly stats:", error);
    return { success: false, msg: error.message };
  }
};

