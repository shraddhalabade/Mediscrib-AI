/**
 * MediScribe Mobile - Patient History Screen
 *
 * Displays list of past consultations for the logged-in patient.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_CONFIG } from '../config/api';

interface Consultation {
  id: string;
  title: string;
  doctor_name: string;
  date: string;
  status: 'completed' | 'in_progress' | 'scheduled';
  chief_complaint: string;
  diagnosis: string[];
}

// Mock data for demonstration
const MOCK_CONSULTATIONS: Consultation[] = [
  {
    id: '1',
    title: 'Follow-up: Fever and Cough',
    doctor_name: 'Dr. Sarah Johnson',
    date: new Date().toISOString(),
    status: 'completed',
    chief_complaint: 'Fever and cough for 3 days',
    diagnosis: ['Acute bronchitis', 'Viral upper respiratory infection'],
  },
  {
    id: '2',
    title: 'Annual Physical',
    doctor_name: 'Dr. Sarah Johnson',
    date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'completed',
    chief_complaint: 'Routine annual examination',
    diagnosis: ['Healthy adult', 'Preventive care'],
  },
  {
    id: '3',
    title: 'Headache Consultation',
    doctor_name: 'Dr. Michael Chen',
    date: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'completed',
    chief_complaint: 'Recurring headaches for 2 weeks',
    diagnosis: ['Tension headache', 'Stress-related'],
  },
];

export function PatientHistoryScreen() {
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Fetch consultations
  const fetchConsultations = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      // In production, fetch from Supabase:
      // const { data, error } = await supabase
      //   .from('consultations')
      //   .select('*')
      //   .eq('patient_id', userId)
      //   .order('created_at', { ascending: false });

      // For demo, use mock data with slight delay
      await new Promise(resolve => setTimeout(resolve, 500));
      setConsultations(MOCK_CONSULTATIONS);
    } catch (err) {
      setError('Failed to load consultation history');
      console.error(err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchConsultations();
  }, [fetchConsultations]);

  // Format date for display
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  // Get status color
  const getStatusColor = (status: Consultation['status']) => {
    switch (status) {
      case 'completed': return '#059669';
      case 'in_progress': return '#f59e0b';
      case 'scheduled': return '#3b82f6';
      default: return '#6b7280';
    }
  };

  // Render consultation item
  const renderItem = ({ item }: { item: Consultation }) => {
    const isExpanded = selectedId === item.id;

    return (
      <TouchableOpacity
        style={[styles.consultationItem, isExpanded && styles.consultationItemExpanded]}
        onPress={() => setSelectedId(isExpanded ? null : item.id)}
        activeOpacity={0.7}
      >
        <View style={styles.consultationHeader}>
          <View style={styles.consultationMain}>
            <Text style={styles.consultationTitle}>{item.title}</Text>
            <Text style={styles.consultationDoctor}>{item.doctor_name}</Text>
          </View>
          <View style={styles.consultationMeta}>
            <Text style={styles.consultationDate}>{formatDate(item.date)}</Text>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
              <Text style={styles.statusText}>{item.status}</Text>
            </View>
          </View>
        </View>

        {isExpanded && (
          <View style={styles.consultationDetails}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Chief Complaint</Text>
              <Text style={styles.detailValue}>{item.chief_complaint}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Diagnosis</Text>
              <View style={styles.diagnosisList}>
                {item.diagnosis.map((dx, index) => (
                  <Text key={index} style={styles.diagnosisItem}>• {dx}</Text>
                ))}
              </View>
            </View>
            <TouchableOpacity style={styles.viewFullButton}>
              <Text style={styles.viewFullText}>View Full Record</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  // Empty state
  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>📋</Text>
      <Text style={styles.emptyTitle}>No Consultations Yet</Text>
      <Text style={styles.emptyMessage}>
        Your consultation history will appear here after your first visit.
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>Visit History</Text>
          <View style={styles.demoBadge}>
            <Text style={styles.demoBadgeText}>Demo Data</Text>
          </View>
        </View>
        <Text style={styles.headerSubtitle}>
          {consultations.length} consultation{consultations.length !== 1 ? 's' : ''}
          {' · '}Backend integration required for real data
        </Text>
      </View>

      {/* Error */}
      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => fetchConsultations()}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Loading */}
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
          <Text style={styles.loadingText}>Loading history...</Text>
        </View>
      ) : (
        <FlatList
          data={consultations}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => fetchConsultations(true)}
              colors={['#3b82f6']}
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  header: {
    backgroundColor: '#1f2937',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
  },
  demoBadge: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  demoBadgeText: {
    color: '#1f2937',
    fontSize: 11,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#9ca3af',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    color: '#dc2626',
    fontSize: 14,
  },
  retryText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#6b7280',
    fontSize: 14,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  consultationItem: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
    overflow: 'hidden',
  },
  consultationItemExpanded: {
    borderColor: '#3b82f6',
    borderWidth: 2,
  },
  consultationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
  },
  consultationMain: {
    flex: 1,
    marginRight: 12,
  },
  consultationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 4,
  },
  consultationDoctor: {
    fontSize: 14,
    color: '#6b7280',
  },
  consultationMeta: {
    alignItems: 'flex-end',
  },
  consultationDate: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 6,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  consultationDetails: {
    backgroundColor: '#f9fafb',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  detailRow: {
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 14,
    color: '#1f2937',
    lineHeight: 20,
  },
  diagnosisList: {
    marginTop: 2,
  },
  diagnosisItem: {
    fontSize: 14,
    color: '#1f2937',
    lineHeight: 22,
  },
  viewFullButton: {
    backgroundColor: '#3b82f6',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  viewFullText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 40,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  emptyMessage: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default PatientHistoryScreen;
