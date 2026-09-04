import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { useCurrency } from '@/hooks/useCurrency';
import { useBalanceSheet } from '@/hooks/useAccounting';
import { Download, Printer, TrendingUp, TrendingDown, Scale } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { exportToCSV, exportToExcel } from '@/utils/exportUtils';
import { openPrintWindow, escapeHtml } from '@/utils/print';
import { receiptService } from '@/services/receiptService';
import { format } from 'date-fns';

export const BalanceSheet = () => {
  const [asOfDate, setAsOfDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [organizationName, setOrganizationName] = useState<string>('');
  const { currencyCode, formatCurrency } = useCurrency();

  const { data: response, isLoading, error } = useBalanceSheet({
    asOfDate: asOfDate || undefined,
  });
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const configRes = await receiptService.getCurrentReceiptConfig();
        setLogoUrl(configRes.data.logo || '');
        setOrganizationName(configRes.data.schoolName || '');
      } catch (err) {
        console.error('Failed to fetch receipt config:', err);
      }
    };
    fetchConfig();
  }, []);

  const data = response?.data;
  const formatExportAmount = (value: number | string | undefined | null) =>
    value === '' ? '' : formatCurrency(value);

  const handleExportCSV = () => {
    if (!data) return;

    const exportData = [
      { category: 'Assets', item: 'Cash and Bank', amount: data.assets.cashAndBank },
      { category: 'Assets', item: 'Accounts Receivable', amount: data.assets.accountsReceivable },
      { category: 'Assets', item: 'Total Assets', amount: data.assets.totalAssets },
      { category: '', item: '', amount: '' },
      { category: 'Liabilities', item: 'Accounts Payable', amount: data.liabilities.accountsPayable },
      { category: 'Liabilities', item: 'Total Liabilities', amount: data.liabilities.totalLiabilities },
      { category: '', item: '', amount: '' },
      { category: 'Equity', item: 'Retained Earnings', amount: data.equity.retainedEarnings },
      { category: 'Equity', item: 'Total Equity', amount: data.equity.totalEquity },
    ];

    exportToCSV({
      data: exportData,
      columns: [
        { key: 'category', label: 'Category' },
        { key: 'item', label: 'Item' },
        { key: 'amount', label: `Amount (${currencyCode})`, formatter: formatExportAmount },
      ],
      filename: `balance_sheet_${asOfDate}.csv`,
    });
  };

  const handleExportExcel = () => {
    if (!data) return;

    const exportData = [
      { category: 'Assets', item: 'Cash and Bank', amount: data.assets.cashAndBank },
      { category: 'Assets', item: 'Accounts Receivable', amount: data.assets.accountsReceivable },
      { category: 'Assets', item: 'Total Assets', amount: data.assets.totalAssets },
      { category: '', item: '', amount: '' },
      { category: 'Liabilities', item: 'Accounts Payable', amount: data.liabilities.accountsPayable },
      { category: 'Liabilities', item: 'Total Liabilities', amount: data.liabilities.totalLiabilities },
      { category: '', item: '', amount: '' },
      { category: 'Equity', item: 'Retained Earnings', amount: data.equity.retainedEarnings },
      { category: 'Equity', item: 'Total Equity', amount: data.equity.totalEquity },
    ];

    exportToExcel({
      data: exportData,
      columns: [
        { key: 'category', label: 'Category' },
        { key: 'item', label: 'Item' },
        { key: 'amount', label: `Amount (${currencyCode})`, formatter: formatExportAmount },
      ],
      filename: `balance_sheet_${asOfDate}.xlsx`,
      sheetName: 'Balance Sheet',
    });
  };

  const handlePrint = () => {
    if (!data) return;

    const row = (label: string, value: number, total = false) => `
      <div class="row${total ? ' total' : ''}">
        <label>${escapeHtml(label)}</label>
        <value>${escapeHtml(formatCurrency(value))}</value>
      </div>
    `;

    openPrintWindow({
      title: 'Balance Sheet',
      logoUrl,
      organizationName,
      subtitleLines: [`As of ${format(new Date(asOfDate), 'dd MMMM yyyy')}`],
      extraCss: `
        .section { margin: 30px 0; }
        .section h2 { font-size: 18px; margin-bottom: 15px; color: #333; border-bottom: 2px solid #666; padding-bottom: 5px; }
        .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; }
        .row.total { border-top: 2px solid #333; border-bottom: 2px solid #333; font-weight: bold; font-size: 16px; margin-top: 10px; }
        .row label { color: #666; }
        .row value { font-weight: 600; }
        .balanced { text-align: center; padding: 20px; background: #d4edda; color: #155724; border-radius: 8px; margin-top: 30px; font-size: 16px; font-weight: bold; }
        .unbalanced { text-align: center; padding: 20px; background: #f8d7da; color: #721c24; border-radius: 8px; margin-top: 30px; font-size: 16px; font-weight: bold; }
      `,
      bodyHtml: `
        <div class="section">
          <h2>Assets</h2>
          ${row('Cash and Bank', data.assets.cashAndBank)}
          ${row('Accounts Receivable', data.assets.accountsReceivable)}
          ${row('Total Assets', data.assets.totalAssets, true)}
        </div>
        <div class="section">
          <h2>Liabilities</h2>
          ${row('Accounts Payable', data.liabilities.accountsPayable)}
          ${row('Total Liabilities', data.liabilities.totalLiabilities, true)}
        </div>
        <div class="section">
          <h2>Equity</h2>
          ${row('Retained Earnings', data.equity.retainedEarnings)}
          ${row('Total Equity', data.equity.totalEquity, true)}
        </div>
        <div class="${data.isBalanced ? 'balanced' : 'unbalanced'}">
          ${data.isBalanced ? '✓ Balance Sheet is Balanced' : '⚠ Balance Sheet is NOT Balanced - Please review'}
        </div>
      `,
    });
  };

  return (
    <AppLayout>
      <div className="space-y-4">
        {/* Header */}
        <PageHeader title="Balance Sheet" subtitle="Financial position statement" icon={Scale}>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={!data}>
            <Printer className="w-4 h-4 mr-2" />
            Print
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={!data}>
            <Download className="w-4 h-4 mr-2" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={!data}>
            <Download className="w-4 h-4 mr-2" />
            Excel
          </Button>
        </PageHeader>

        {/* Date Filter */}
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-3">
            <div className="space-y-1">
              <Label className="text-xs">As of Date</Label>
              <DatePicker
                value={asOfDate}
                onChange={setAsOfDate}
                placeholder="Select date"
              />
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="text-center py-8">Loading...</div>
        ) : error ? (
          <div className="text-center py-8 text-red-600">Error loading balance sheet</div>
        ) : data ? (
          <>
            {/* Balance Status */}
            <Card className={data.isBalanced ? 'border-green-500' : 'border-red-500'}>
              <CardContent className="p-3">
                <div
                  className={`flex items-center justify-center gap-2 text-sm font-semibold ${
                    data.isBalanced ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  <Scale className="w-4 h-4" />
                  {data.isBalanced ? 'Balance Sheet is Balanced' : 'Balance Sheet is NOT Balanced'}
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              {/* Assets */}
              <Card>
                <CardHeader className="p-3 pb-0">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <TrendingUp className="w-4 h-4 text-green-600" />
                    Assets
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center py-1.5 border-b text-sm">
                      <span className="text-muted-foreground">Cash and Bank</span>
                      <span className="font-medium">{formatCurrency(data.assets.cashAndBank)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b text-sm">
                      <span className="text-muted-foreground">Accounts Receivable</span>
                      <span className="font-medium">{formatCurrency(data.assets.accountsReceivable)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t-2 border-primary">
                      <span className="font-bold text-sm">Total Assets</span>
                      <span className="font-bold text-lg text-green-600">
                        {formatCurrency(data.assets.totalAssets)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Liabilities & Equity */}
              <div className="space-y-4">
                {/* Liabilities */}
                <Card>
                  <CardHeader className="p-3 pb-0">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <TrendingDown className="w-4 h-4 text-red-600" />
                      Liabilities
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3">
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center py-1.5 border-b text-sm">
                        <span className="text-muted-foreground">Accounts Payable</span>
                        <span className="font-medium">{formatCurrency(data.liabilities.accountsPayable)}</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t-2 border-primary">
                        <span className="font-bold text-sm">Total Liabilities</span>
                        <span className="font-bold text-base text-red-600">
                          {formatCurrency(data.liabilities.totalLiabilities)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Equity */}
                <Card>
                  <CardHeader className="p-3 pb-0">
                    <CardTitle className="text-sm">Equity</CardTitle>
                  </CardHeader>
                  <CardContent className="p-3">
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center py-1.5 border-b text-sm">
                        <span className="text-muted-foreground">Retained Earnings</span>
                        <span className="font-medium">{formatCurrency(data.equity.retainedEarnings)}</span>
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t-2 border-primary">
                        <span className="font-bold text-sm">Total Equity</span>
                        <span className="font-bold text-base text-blue-600">
                          {formatCurrency(data.equity.totalEquity)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Accounting Equation */}
            <Card>
              <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm">Accounting Equation</CardTitle>
              </CardHeader>
              <CardContent className="p-3">
                <div className="text-center space-y-2">
                  <div className="text-sm">
                    <span className="font-semibold">Assets</span> ={' '}
                    <span className="font-semibold">Liabilities</span> +{' '}
                    <span className="font-semibold">Equity</span>
                  </div>
                  <div className="text-lg font-bold">
                    <span className="text-green-600">{formatCurrency(data.totalAssetsAndEquity)}</span> ={' '}
                    <span className="text-red-600">{formatCurrency(data.liabilities.totalLiabilities)}</span>{' '}
                    +{' '}
                    <span className="text-blue-600">{formatCurrency(data.equity.totalEquity)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </AppLayout>
  );
};
